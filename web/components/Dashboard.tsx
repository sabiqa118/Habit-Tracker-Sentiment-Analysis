"use client";

import { useCallback, useEffect, useState } from "react";
import type { Entry, Habit, Insight, MoodPoint } from "@/lib/types";

const EMOJI: Record<string, string> = {
  joy: "😊", sadness: "😢", anger: "😠", fear: "😨", surprise: "😮", disgust: "🤢", neutral: "😐",
};

function fmtScore(n: number | null) {
  if (n === null || n === undefined) return "–";
  return (n > 0 ? "+" : "") + n.toFixed(2);
}

export default function Dashboard() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [trend, setTrend] = useState<MoodPoint[]>([]);
  const [newHabit, setNewHabit] = useState("");
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showSupport, setShowSupport] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [h, e, i] = await Promise.all([
        fetch("/api/habits").then((r) => r.json()),
        fetch("/api/entries").then((r) => r.json()),
        fetch("/api/insights").then((r) => r.json()),
      ]);
      setHabits(h);
      setEntries(e);
      setInsights(i.insights);
      setTrend(i.trend);
      setError(null);
    } catch {
      setError("Couldn't reach the API. Is the database running?");
    }
  }, []);

  useEffect(() => {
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
    await fetch("/api/habits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newHabit }),
    });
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
      setNotice(data.error ?? "Something went wrong");
      return;
    }
    setDraft("");
    if (data.analysis?.needs_support) {
      setShowSupport(true);
    } else if (!data.analyzed) {
      setNotice("Saved. Mood analysis is unavailable right now and will be skipped for this entry.");
    } else {
      const a = data.analysis;
      setNotice(
        `Saved. Reads as ${a.sentiment.label} (${fmtScore(a.sentiment.score)})` +
          (a.top_emotion ? `, mostly ${a.top_emotion} ${EMOJI[a.top_emotion] ?? ""}` : "") + "."
      );
    }
    load();
  }

  return (
    <div className="grid">
      {error && <div className="card error">{error}</div>}

      {showSupport && (
        <div className="card support" role="alert">
          <h2>That sounds really hard.</h2>
          <p>
            Your entry is saved. If you&apos;re thinking about hurting yourself, please reach out to someone now.
            You don&apos;t have to handle this alone.
          </p>
          <ul>
            <li>In immediate danger: call your local emergency number (112 in the EU, 911 in the US).</li>
            <li>
              Find a free, confidential helpline in your country:{" "}
              <a href="https://findahelpline.com" target="_blank" rel="noreferrer">findahelpline.com</a>
            </li>
            <li>Or message someone you trust and tell them how you&apos;re feeling.</li>
          </ul>
          <button className="ghost" onClick={() => setShowSupport(false)}>Close</button>
        </div>
      )}

      <section className="card">
        <h2>Today&apos;s habits</h2>
        <ul className="habits">
          {habits.map((h) => (
            <li key={h.id}>
              <label>
                <input type="checkbox" checked={h.done_today} onChange={() => toggle(h.id)} />
                <span>{h.name}</span>
              </label>
              {h.streak > 0 && <span className="streak">🔥 {h.streak}</span>}
            </li>
          ))}
        </ul>
        <form onSubmit={addHabit} className="row">
          <input value={newHabit} onChange={(e) => setNewHabit(e.target.value)} placeholder="New habit…" maxLength={80} />
          <button type="submit">Add</button>
        </form>
      </section>

      <section className="card">
        <h2>Journal</h2>
        <form onSubmit={saveEntry}>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="How did today go?"
            rows={5}
            maxLength={5000}
          />
          <button type="submit" disabled={saving}>{saving ? "Analyzing…" : "Save entry"}</button>
        </form>
        {notice && <p className="notice">{notice}</p>}
      </section>

      <section className="card wide">
        <h2>What&apos;s working</h2>
        <MoodChart points={trend} />
        {insights.length === 0 ? (
          <p className="muted">Keep logging. Insights appear once a habit has at least 3 days done and 3 days skipped.</p>
        ) : (
          <ul className="insights">
            {insights.map((i) => (
              <li key={i.habit_id}>
                <strong>{i.name}</strong>
                <span className={i.diff >= 0 ? "up" : "down"}>{fmtScore(i.diff)}</span>
                <span className="muted">
                  mood {fmtScore(i.with_habit)} on {i.n_with} days you did it vs {fmtScore(i.without_habit)} on{" "}
                  {i.n_without} days you didn&apos;t
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small">Patterns in your own data, not proof of cause and effect.</p>
      </section>

      <section className="card wide">
        <h2>Recent entries</h2>
        <ul className="entries">
          {entries.map((e) => (
            <li key={e.id}>
              <div className="meta">
                <span>{e.day}</span>
                {e.sentiment_label ? (
                  <span className={`pill ${e.sentiment_label}`}>
                    {e.top_emotion ? `${EMOJI[e.top_emotion] ?? ""} ` : ""}
                    {e.sentiment_label} {fmtScore(e.sentiment_score)}
                  </span>
                ) : (
                  <span className="pill">not analyzed</span>
                )}
              </div>
              <p>{e.body}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function MoodChart({ points }: { points: MoodPoint[] }) {
  if (points.length < 2) return null;
  const w = 600, h = 120, pad = 8;
  const x = (i: number) => pad + (i * (w - 2 * pad)) / (points.length - 1);
  const y = (s: number) => h / 2 - (s * (h / 2 - pad));
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="chart" role="img" aria-label="Mood over the last 30 days">
      <line x1={pad} x2={w - pad} y1={h / 2} y2={h / 2} className="zero" />
      <path d={d} className="line" />
      {points.map((p, i) => (
        <circle key={p.day} cx={x(i)} cy={y(p.score)} r={3} className="dot">
          <title>{`${p.day}: ${fmtScore(p.score)}`}</title>
        </circle>
      ))}
    </svg>
  );
}
