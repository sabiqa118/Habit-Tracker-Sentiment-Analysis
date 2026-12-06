"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Comparison, DayMood, Entry, Habit, Insight, InsightsResponse } from "@/lib/types";

const MIN_DAYS = 3;
const ENTRIES_SHOWN = 6; // keep in sync with MIN_DAYS_EACH_SIDE in api/insights

function signed(n: number | null | undefined, digits = 2) {
  if (n === null || n === undefined) return "";
  const s = Math.abs(n).toFixed(digits);
  return n > 0 ? `+${s}` : n < 0 ? `−${s}` : s;
}

function tone(score: number | null | undefined) {
  if (score === null || score === undefined) return "none";
  if (score >= 0.2) return "pos";
  if (score <= -0.2) return "neg";
  return "neu";
}

function parseDay(day: string) {
  return new Date(`${day}T00:00:00`);
}

function shortDate(day: string) {
  return parseDay(day).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export type ViewerInfo = { mode: "local" | "user" | "demo"; email: string | null; canWrite: boolean };

export default function Dashboard({ viewer }: { viewer: ViewerInfo }) {
  const readOnly = !viewer.canWrite;
  const [habits, setHabits] = useState<Habit[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [days, setDays] = useState<DayMood[]>([]);
  const [logs, setLogs] = useState<Record<string, string[]>>({});
  const [ranges, setRanges] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [today, setToday] = useState("");

  const [newHabit, setNewHabit] = useState("");
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showSupport, setShowSupport] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    try {
      const probe = await fetch("/api/habits");
      if (probe.status === 401) {
        window.location.href = "/login";
        return;
      }
      const [h, e, i] = await Promise.all([
        probe.json(),
        fetch("/api/entries").then((r) => r.json()),
        fetch("/api/insights").then((r) => r.json() as Promise<InsightsResponse>),
      ]);
      setHabits(h);
      setEntries(e);
      setInsights(i.insights);
      setDays(i.days);
      setLogs(i.logs);
      setRanges(i.ranges);
      setError(null);
    } catch {
      setError("Your journal couldn't be loaded just now. Reload the page in a moment; if it keeps happening, the server can't reach the database.");
    } finally {
      setLoaded(true);
    }
  }, []);

  // Entries saved while the ML service was asleep get analyzed once it answers again.
  const reanalyzeTried = useRef(false);
  useEffect(() => {
    if (reanalyzeTried.current || !viewer.canWrite) return;
    if (!entries.some((e) => e.sentiment_label === null)) return;
    reanalyzeTried.current = true;
    fetch("/api/entries/reanalyze", { method: "POST" })
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => {
        if (r?.updated > 0) load();
      })
      .catch(() => {});
  }, [entries, viewer.canWrite, load]);

  useEffect(() => {
    // Set on the client so the date matches the reader's own time zone
    setToday(new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }));
    load();
  }, [load]);

  async function toggle(id: string) {
    setHabits((hs) => hs.map((h) => (h.id === id ? { ...h, done_today: !h.done_today } : h)));
    await fetch(`/api/habits/${id}/toggle`, { method: "POST" });
    load();
  }

  async function addHabit(e: React.FormEvent) {
    e.preventDefault();
    if (!newHabit.trim()) return;
    const res = await fetch("/api/habits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newHabit }),
    });
    if (!res.ok) {
      setNotice((await res.json().catch(() => ({}))).error ?? "The habit wasn't added. Try again.");
      return;
    }
    setNewHabit("");
    load();
  }

  async function saveEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    setSaving(true);
    setNotice(null);
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: draft }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setNotice(data.error ?? "The entry wasn't saved. Try again.");
      return;
    }
    setDraft("");
    if (data.needs_support) {
      setShowSupport(true);
    } else if (!data.analyzed) {
      setNotice("Entry saved. Mood analysis is offline, so this one won't count towards your patterns.");
    } else {
      const a = data.analysis;
      setNotice(
        `Entry saved. It reads as ${a.sentiment.label} (${signed(a.sentiment.score)})` +
          (a.top_emotion ? `, mostly ${a.top_emotion}.` : ".")
      );
    }
    load();
  }

  return (
    <>
      <header className="masthead">
        <span className="wordmark">MoodHabit</span>
        <div className="account">
          <span className="date">{today}</span>
          {viewer.mode !== "local" && (
            <form action="/auth/signout" method="post">
              <button type="submit" className="linkish" title={viewer.email ?? undefined}>
                {viewer.mode === "demo" ? "Leave demo" : "Sign out"}
              </button>
            </form>
          )}
        </div>
      </header>

      {viewer.mode === "demo" && (
        <div className="demo-banner">
          <p>You&apos;re looking at sample data. Sign in to keep a journal of your own.</p>
          <a href="/login" className="primary button-link">Sign in</a>
        </div>
      )}

      {error && <p className="banner error" role="alert">{error}</p>}

      <section className="today">
        <form className="journal" onSubmit={saveEntry}>
          <fieldset className="plain" disabled={readOnly}>
          <label htmlFor="entry" className="prompt">How did today go?</label>
          <textarea
            id="entry"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={readOnly ? "Writing is turned off in the demo." : "A few honest lines is enough."}
            rows={6}
            maxLength={5000}
          />
          <div className="journal-foot">
            <span className="count">{draft.length > 0 ? `${draft.length} / 5000` : ""}</span>
            <button type="submit" className="primary" disabled={saving || !draft.trim()}>
              {saving ? "Saving…" : "Save entry"}
            </button>
          </div>
          </fieldset>
          <p className="notice" aria-live="polite">{notice}</p>

          {showSupport && (
            <div className="support" role="alert">
              <h2>That sounds really heavy.</h2>
              <p>
                Your entry is saved. If you&apos;re thinking about hurting yourself, please talk to someone now.
                You don&apos;t have to carry this alone.
              </p>
              <ul>
                <li>In immediate danger, call your local emergency number (112 in the EU, 911 in the US).</li>
                <li>
                  Find a free, confidential helpline in your country at{" "}
                  <a href="https://findahelpline.com" target="_blank" rel="noreferrer">findahelpline.com</a>.
                </li>
                <li>Or message someone you trust and tell them how you&apos;re feeling.</li>
              </ul>
              <button type="button" className="quiet" onClick={() => setShowSupport(false)}>Close</button>
            </div>
          )}
        </form>

        <aside className="habits" aria-labelledby="habits-title">
          <h2 id="habits-title">Today&apos;s habits</h2>
          {loaded && habits.length === 0 && <p className="muted">Add the first habit you want to keep track of.</p>}
          <ul>
            {habits.map((h) => (
              <li key={h.id}>
                <label className="habit">
                  <input type="checkbox" checked={h.done_today} onChange={() => toggle(h.id)} disabled={readOnly} />
                  <span className="habit-name">{h.name}</span>
                  <span className="habit-streak">
                    {h.streak > 1 ? `${h.streak} days running` : h.streak === 1 ? "1 day" : ""}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {!readOnly && <form onSubmit={addHabit} className="add-habit">
            <label htmlFor="new-habit" className="visually-hidden">New habit</label>
            <input
              id="new-habit"
              value={newHabit}
              onChange={(e) => setNewHabit(e.target.value)}
              placeholder="Add a habit"
              maxLength={80}
            />
            <button type="submit" className="quiet" disabled={!newHabit.trim()}>Add</button>
          </form>}
        </aside>
      </section>

      <Ledger days={days} habits={habits} logs={logs} insights={insights} ranges={ranges} />

      <section className="entries" aria-labelledby="entries-title">
        <h2 id="entries-title">Earlier entries</h2>
        {loaded && entries.length === 0 && <p className="muted">Your entries will collect here.</p>}
        <ol>
          {(showAll ? entries : entries.slice(0, ENTRIES_SHOWN)).map((e) => (
            <li key={e.id}>
              <time dateTime={e.day}>{shortDate(e.day)}</time>
              <div>
                <p className="entry-body">{e.body}</p>
                <p className={`entry-read ${tone(e.sentiment_score)}`}>
                  {e.sentiment_label
                    ? `${e.sentiment_label[0].toUpperCase()}${e.sentiment_label.slice(1)}, ${signed(e.sentiment_score)}` +
                      (e.top_emotion ? `, mostly ${e.top_emotion}` : "")
                    : "Not analyzed"}
                </p>
              </div>
            </li>
          ))}
        </ol>
        {entries.length > ENTRIES_SHOWN && (
          <button type="button" className="quiet more" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show fewer entries" : `Show all ${entries.length} entries`}
          </button>
        )}
      </section>
    </>
  );
}

/** Mood bars and habit marks share the same day columns, so patterns line up visually. */
function Ledger({
  days,
  habits,
  logs,
  insights,
  ranges,
}: {
  days: DayMood[];
  habits: Habit[];
  logs: Record<string, string[]>;
  insights: Insight[];
  ranges: boolean;
}) {
  const byHabit = useMemo(() => new Map(insights.map((i) => [i.habit_id, i])), [insights]);
  const logged = useMemo(
    () => Object.fromEntries(Object.entries(logs).map(([id, ds]) => [id, new Set(ds)])),
    [logs]
  );
  if (days.length === 0) return null;

  const cols = { gridTemplateColumns: `var(--label-w) repeat(${days.length}, minmax(0, 1fr)) var(--effect-w)` };
  const lastIndex = days.length - 1;

  return (
    <section className="ledger" aria-labelledby="ledger-title">
      <div className="ledger-head">
        <h2 id="ledger-title">The last 30 days</h2>
        <p className="muted">
          Each column is a day. Bars show how your entries read, from low to good. Marks show the habits you
          kept, and the number beside each habit is how much better your mood was on days you kept it.
        </p>
      </div>

      <div className="ledger-scroll">
        <div className="ledger-grid" style={cols} role="table" aria-label="Mood and habits by day">
          <div className="row mood" role="row">
            <span className="row-label" role="rowheader">Mood</span>
            {days.map((d, i) => {
              const t = tone(d.score);
              const h = d.score === null ? 0 : Math.max(0.06, Math.abs(d.score));
              return (
                <span key={d.day} className="cell" role="cell" title={`${shortDate(d.day)}: ${d.score === null ? "no entry" : signed(d.score)}`}>
                  {d.score === null ? (
                    <span className="gap" />
                  ) : (
                    <span
                      className={`bar ${t} ${d.score >= 0 ? "up" : "down"}`}
                      style={{ "--h": h, "--i": i } as React.CSSProperties}
                    />
                  )}
                </span>
              );
            })}
            <span className="effect-head" role="columnheader">Mood difference</span>
          </div>

          {habits.map((h) => {
            const set = logged[h.id] ?? new Set<string>();
            const ins = byHabit.get(h.id);
            return (
              <div className="row habit-row" role="row" key={h.id}>
                <span className="row-label" role="rowheader">
                  {h.name}
                  <span className={`effect-inline ${effectTone(ins?.same_day ?? null)}`}>
                    {ins?.same_day
                      ? signed(ins.same_day.diff) + (ins.same_day.confident === false ? ", could be chance" : "")
                      : "Not enough days"}
                  </span>
                </span>
                {days.map((d) => (
                  <span key={d.day} className="cell" role="cell" title={`${h.name}, ${shortDate(d.day)}: ${set.has(d.day) ? "done" : "not done"}`}>
                    <span className={set.has(d.day) ? "mark on" : "mark"} />
                  </span>
                ))}
                <span className="effect" role="cell">
                  <Effect insight={ins} />
                </span>
              </div>
            );
          })}

          <div className="row axis" aria-hidden="true">
            <span />
            {days.map((d, i) => (
              <span key={d.day} className="tick">
                {i === lastIndex ? "Today" : i % 7 === 1 ? parseDay(d.day).getDate() : ""}
              </span>
            ))}
            <span />
          </div>
        </div>
      </div>

      <p className="footnote muted">
        {ranges
          ? "The bar beside each number is the range the real difference most likely falls in, with the vertical tick at zero. A habit is only coloured when that whole range sits above or below zero; otherwise the difference could be chance. Ranges are 95% confidence across all your habits together, so tracking more habits doesn’t produce more false alarms. "
          : "Confidence ranges are unavailable while the analysis service is offline, so these are plain averages. "}
        These are patterns in your own entries, not proof of cause and effect.
      </p>
    </section>
  );
}

function effectTone(c: Comparison | null) {
  if (!c) return "muted";
  if (c.confident === null) return c.diff >= 0.05 ? "pos" : c.diff <= -0.05 ? "neg" : "neu"; // no ranges available
  if (!c.confident) return "neu";
  return c.diff > 0 ? "pos" : "neg";
}

function emotionText(shifts: Insight["emotion_shifts"]) {
  const parts = shifts.map((s) => `${s.diff > 0 ? "more" : "less"} ${s.emotion}`);
  if (parts.length === 0) return "";
  const text = parts.join(", ");
  return text[0].toUpperCase() + text.slice(1);
}

function Effect({ insight }: { insight: Insight | undefined }) {
  const c = insight?.same_day ?? null;
  if (!c) return <span className="effect-note">Needs {MIN_DAYS} days each way</span>;

  const t = effectTone(c);
  const next = insight?.next_day;
  let note: string;
  if (c.confident === false) note = "Could be chance";
  else if (c.confident && insight && insight.emotion_shifts.length > 0) note = emotionText(insight.emotion_shifts);
  else note = `${c.n_with} days kept, ${c.n_without} not`;

  return (
    <>
      <span className="effect-top">
        <strong className={t}>{signed(c.diff)}</strong>
        {c.ci_low !== null && c.ci_high !== null && <Whisker c={c} tone={t} />}
      </span>
      <span className="effect-note">{note}</span>
      {next?.confident && (
        <span className="effect-note">
          {next.diff > 0 ? "Also lifts" : "Also lowers"} the next day ({signed(next.diff)})
        </span>
      )}
    </>
  );
}

/** Confidence range on a fixed -0.8..+0.8 scale (real differences rarely go further), zero marked. */
const WHISKER_SPAN = 0.8;
function Whisker({ c, tone }: { c: Comparison; tone: string }) {
  const w = 124, h = 16, mid = w / 2;
  const x = (v: number) => mid + (Math.max(-WHISKER_SPAN, Math.min(WHISKER_SPAN, v)) / WHISKER_SPAN) * (mid - 4);
  const lo = x(c.ci_low ?? c.diff), hi = x(c.ci_high ?? c.diff);
  return (
    <svg className={`whisker ${tone}`} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
      aria-label={`95% range ${signed(c.ci_low)} to ${signed(c.ci_high)}`}>
      <title>{`95% range: ${signed(c.ci_low)} to ${signed(c.ci_high)}`}</title>
      <line className="track" x1={2} x2={w - 2} y1={h / 2} y2={h / 2} />
      <line className="zero" x1={mid} x2={mid} y1={1} y2={h - 1} />
      <rect className="range" x={lo} y={h / 2 - 3} width={Math.max(2, hi - lo)} height={6} rx={3} />
      <circle className="dot" cx={x(c.diff)} cy={h / 2} r={4} />
    </svg>
  );
}
