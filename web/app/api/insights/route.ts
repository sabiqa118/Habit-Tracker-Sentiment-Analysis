import { NextResponse } from "next/server";
import { authorize } from "@/lib/auth";
import { sql } from "@/lib/db";
import { computeInsights, type StatsDay } from "@/lib/ml";
import type { Comparison, Insight } from "@/lib/types";

export const dynamic = "force-dynamic";

const MIN_DAYS_EACH_SIDE = 3; // same as MIN_DAYS in ml/app/insights.py

export async function GET() {
  const auth = await authorize({ write: false });
  if ("error" in auth) return auth.error;
  const uid = auth.viewer.userId;

  // Whole history for the statistics: more days, tighter ranges.
  const daily = await sql`
    select day::text, avg(sentiment_score)::float as score
    from journal_entries
    where user_id = ${uid} and sentiment_score is not null
    group by day order by day
  `;

  const emotionRows = await sql`
    select e.day::text as day, x.key as emotion, avg(x.value::float)::float as p
    from journal_entries e
    cross join lateral jsonb_each_text(e.emotions) x
    where e.user_id = ${uid} and e.emotions is not null
    group by e.day, x.key
  `;
  const emotionsByDay = new Map<string, Record<string, number>>();
  for (const r of emotionRows) {
    const m = emotionsByDay.get(r.day) ?? {};
    m[r.emotion] = r.p;
    emotionsByDay.set(r.day, m);
  }

  const habits = await sql`
    select h.id, h.name, coalesce(array_agg(l.day::text order by l.day) filter (where l.day is not null), '{}') as logged
    from habits h
    left join habit_logs l on l.habit_id = h.id
    where h.user_id = ${uid}
    group by h.id, h.name
  `;

  const statsDays: StatsDay[] = daily.map((d) => ({
    day: d.day,
    score: Math.max(-1, Math.min(1, d.score)),
    emotions: emotionsByDay.get(d.day) ?? {},
  }));

  const fromMl = await computeInsights(
    statsDays,
    habits.map((h) => ({ id: h.id, name: h.name, logged: h.logged as string[] }))
  );

  // If the ML service is down, fall back to plain differences without ranges.
  const insights: Insight[] =
    fromMl ??
    habits.map((h) => {
      const set = new Set<string>(h.logged);
      return {
        habit_id: h.id,
        name: h.name,
        same_day: plainComparison(
          statsDays.filter((d) => set.has(d.day)).map((d) => d.score),
          statsDays.filter((d) => !set.has(d.day)).map((d) => d.score)
        ),
        next_day: null,
        emotion_shifts: [],
      };
    });

  // Fixed 30-day window ending today for the ledger. Days without an analyzed entry
  // have score null, so the columns line up with the habit rows.
  const days = await sql`
    select d::date::text as day, round(avg(e.sentiment_score)::numeric, 3)::float as score
    from generate_series(current_date - 29, current_date, interval '1 day') d
    left join journal_entries e
      on e.day = d::date and e.user_id = ${uid} and e.sentiment_score is not null
    group by d order by d
  `;
  const windowStart = days[0]?.day ?? "";
  const logs: Record<string, string[]> = Object.fromEntries(
    habits.map((h) => [h.id, (h.logged as string[]).filter((d) => d >= windowStart)])
  );

  return NextResponse.json({ insights, days, logs, ranges: fromMl !== null });
}

function plainComparison(withVals: number[], withoutVals: number[]): Comparison | null {
  if (withVals.length < MIN_DAYS_EACH_SIDE || withoutVals.length < MIN_DAYS_EACH_SIDE) return null;
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const w = mean(withVals);
  const wo = mean(withoutVals);
  return {
    diff: w - wo,
    ci_low: null,
    ci_high: null,
    with_mean: w,
    without_mean: wo,
    n_with: withVals.length,
    n_without: withoutVals.length,
    confident: null,
  };
}
