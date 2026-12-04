import { NextResponse } from "next/server";
import { authorize } from "@/lib/auth";
import { sql } from "@/lib/db";
import { habitLimitMessage } from "@/lib/limits";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await authorize({ write: false });
  if ("error" in auth) return auth.error;
  const uid = auth.viewer.userId;

  // Streak = length of the run of consecutive logged days ending today or yesterday
  const habits = await sql`
    with runs as (
      select habit_id, day,
             day - (row_number() over (partition by habit_id order by day))::int as grp
      from habit_logs
    ),
    islands as (
      select habit_id, max(day) as last_day, count(*)::int as len
      from runs group by habit_id, grp
    )
    select h.id, h.name,
           exists (select 1 from habit_logs l where l.habit_id = h.id and l.day = current_date) as done_today,
           coalesce((select max(len) from islands i
                     where i.habit_id = h.id and i.last_day >= current_date - 1), 0) as streak
    from habits h
    where h.user_id = ${uid}
    order by h.created_at, h.name
  `;
  return NextResponse.json(habits);
}

export async function POST(req: Request) {
  const auth = await authorize({ write: true });
  if ("error" in auth) return auth.error;

  const { name } = await req.json().catch(() => ({}));
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!trimmed || trimmed.length > 80) {
    return NextResponse.json({ error: "Name must be 1-80 characters" }, { status: 400 });
  }
  const limited = await habitLimitMessage(auth.viewer.userId);
  if (limited) return NextResponse.json({ error: limited }, { status: 429 });

  const [habit] = await sql`
    insert into habits (user_id, name) values (${auth.viewer.userId}, ${trimmed})
    returning id, name
  `;
  return NextResponse.json({ ...habit, done_today: false, streak: 0 }, { status: 201 });
}
