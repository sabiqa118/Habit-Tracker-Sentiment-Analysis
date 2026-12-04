import { sql } from "./db";

// Counted in the database, so limits hold across serverless instances on Vercel.
export const ENTRY_LIMITS = { perMinute: 5, perDay: 50 };
export const MAX_HABITS = 30;

/** Returns a message if this user is writing too fast, otherwise null. */
export async function entryLimitMessage(userId: string): Promise<string | null> {
  const [r] = await sql`
    select count(*) filter (where created_at > now() - interval '1 minute')::int as minute,
           count(*)::int as day
    from journal_entries
    where user_id = ${userId} and created_at > now() - interval '1 day'
  `;
  if (r.minute >= ENTRY_LIMITS.perMinute) return "You're saving entries faster than the app allows. Wait a minute, then try again.";
  if (r.day >= ENTRY_LIMITS.perDay) return `That's the limit of ${ENTRY_LIMITS.perDay} entries a day. It resets tomorrow.`;
  return null;
}

export async function habitLimitMessage(userId: string): Promise<string | null> {
  const [r] = await sql`select count(*)::int as n from habits where user_id = ${userId}`;
  return r.n >= MAX_HABITS ? `You can track up to ${MAX_HABITS} habits. Remove one to add another.` : null;
}
