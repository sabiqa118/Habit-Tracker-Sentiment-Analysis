import { NextResponse } from "next/server";
import { sql, DEMO_USER } from "@/lib/db";

export const dynamic = "force-dynamic";

// Don't claim a pattern from a handful of days
const MIN_DAYS_EACH_SIDE = 3;

export async function GET() {
  // One mood value per day = average of that day's entries
  const insights = await sql`
    with daily as (
      select day, avg(sentiment_score) as score
      from journal_entries
      where user_id = ${DEMO_USER} and sentiment_score is not null
      group by day
    )
    select h.id as habit_id, h.name,
           avg(d.score) filter (where l.day is not null)::float as with_habit,
           avg(d.score) filter (where l.day is null)::float     as without_habit,
           count(*) filter (where l.day is not null)::int       as n_with,
           count(*) filter (where l.day is null)::int           as n_without
    from habits h
    cross join daily d
    left join habit_logs l on l.habit_id = h.id and l.day = d.day
    where h.user_id = ${DEMO_USER}
    group by h.id, h.name
  `;

  const result = insights
    .filter((r) => r.n_with >= MIN_DAYS_EACH_SIDE && r.n_without >= MIN_DAYS_EACH_SIDE)
    .map((r) => ({ ...r, diff: r.with_habit - r.without_habit }))
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));

  // Fixed 30-day window ending today. Days without an analyzed entry have score null,
  // so the ledger columns line up with the habit rows.
  const days = await sql`
    select d::date::text as day, round(avg(e.sentiment_score)::numeric, 3)::float as score
    from generate_series(current_date - 29, current_date, interval '1 day') d
    left join journal_entries e
      on e.day = d::date and e.user_id = ${DEMO_USER} and e.sentiment_score is not null
    group by d order by d
  `;

  const logRows = await sql`
    select l.habit_id, array_agg(l.day::text order by l.day) as days
    from habit_logs l
    join habits h on h.id = l.habit_id
    where h.user_id = ${DEMO_USER} and l.day >= current_date - 29
    group by l.habit_id
  `;
  const logs: Record<string, string[]> = Object.fromEntries(logRows.map((r) => [r.habit_id, r.days]));

  return NextResponse.json({ insights: result, days, logs });
}
