import { sql } from "./db";

/**
 * The demo account's sample data was written on the day it was loaded, so over time it
 * would slide out of the 30-day view. This shifts all of it forward so the latest day is
 * yesterday. It's a no-op on most visits; an advisory lock stops two visitors shifting twice.
 */
export async function refreshDemoDates(userId: string): Promise<void> {
  const [quick] = await sql`
    select (current_date - 1) - max(day) as shift from journal_entries where user_id = ${userId}
  `;
  if (!quick?.shift || quick.shift <= 0) return;

  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('moodhabit-demo-refresh'))`;
    const [r] = await tx`
      select (current_date - 1) - max(day) as shift from journal_entries where user_id = ${userId}
    `;
    const shift: number = r?.shift ?? 0;
    if (shift <= 0) return; // another request already did it

    await tx`update journal_entries set day = day + ${shift}::int where user_id = ${userId}`;
    // Delete and re-insert: shifting in place could collide with the (habit_id, day) primary key
    const logs = await tx`
      delete from habit_logs l using habits h
      where l.habit_id = h.id and h.user_id = ${userId}
      returning l.habit_id, l.day::text as day
    `;
    if (logs.length > 0) {
      await tx`
        insert into habit_logs (habit_id, day)
        select habit_id, day::date + ${shift}::int
        from unnest(${tx.array(logs.map((l) => l.habit_id))}::uuid[], ${tx.array(logs.map((l) => l.day))}::text[]) as t(habit_id, day)
      `;
    }
  });
}
