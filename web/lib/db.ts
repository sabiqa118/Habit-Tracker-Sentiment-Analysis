import postgres from "postgres";

// Same code talks to local Postgres and to Supabase: only DATABASE_URL changes.
const globalForDb = globalThis as unknown as { sql?: ReturnType<typeof postgres> };

export const sql =
  globalForDb.sql ??
  postgres(process.env.DATABASE_URL ?? "postgres://moodhabit:moodhabit@localhost:5432/moodhabit", {
    max: 5,
    // Supabase's transaction pooler (port 6543) doesn't support prepared statements
    prepare: !process.env.DATABASE_URL?.includes(":6543"),
  });

if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;

// Until auth lands (docs/PLAN.md, week 4) everything belongs to the demo user.
export const DEMO_USER = "00000000-0000-0000-0000-000000000001";
