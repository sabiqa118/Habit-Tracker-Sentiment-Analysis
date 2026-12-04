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

  const trend = await sql`
    select day::text, round(avg(sentiment_score)::numeric, 3)::float as score
    from journal_entries
    where user_id = ${DEMO_USER} and sentiment_score is not null and day >= current_date - 30
    group by day order by day
  `;

  return NextResponse.json({ insights: result, trend });
}
