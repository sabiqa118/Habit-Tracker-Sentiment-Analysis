import { NextResponse } from "next/server";
import { authorize } from "@/lib/auth";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/** Toggle today's check-in for a habit. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize({ write: true });
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Bad id" }, { status: 400 });

  const [owned] = await sql`select 1 from habits where id = ${id} and user_id = ${auth.viewer.userId}`;
  if (!owned) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const deleted = await sql`
    delete from habit_logs where habit_id = ${id} and day = current_date returning 1
  `;
  if (deleted.length === 0) {
    await sql`insert into habit_logs (habit_id, day) values (${id}, current_date) on conflict do nothing`;
  }
  return NextResponse.json({ done_today: deleted.length === 0 });
}
