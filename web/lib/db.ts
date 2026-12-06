import postgres from "postgres";

// Same code talks to local Postgres and to Supabase: only DATABASE_URL changes.
const globalForDb = globalThis as unknown as { sql?: ReturnType<typeof postgres> };

const url = process.env.DATABASE_URL?.trim();
if (url) {
  // Fail with a readable message instead of ERR_INVALID_URL; never print the value (it holds the password).
  let ok = /^postgres(ql)?:\/\//.test(url);
  try {
    new URL(url);
  } catch {
    ok = false;
  }
  if (!ok) {
    throw new Error(
      "DATABASE_URL is not a valid connection string. It must start with postgresql:// " +
        "and have no quotes around it and no 'DATABASE_URL=' inside the value. " +
        "Encode special characters in the password: # -> %23, @ -> %40, / -> %2F, ? -> %3F."
    );
  }
}

// Encrypt the connection to any non-local database (Supabase). postgres.js does NOT use TLS by
// default, so without this, queries and journal text would cross the internet in plain text.
//   DB_SSL=require     encrypt (default for remote hosts)
//   DB_SSL=verify-full encrypt and verify the server certificate against DATABASE_CA_CERT
//   DB_SSL=disable     plain text (only sensible for a local database)
// With DATABASE_CA_CERT set (the PEM from Supabase > Database settings > SSL), the certificate is
// verified too, which also protects against someone impersonating the database server.
function isLocalHost(connectionString: string) {
  const host = new URL(connectionString).hostname.replace(/^\[|\]$/g, "");
  return ["localhost", "127.0.0.1", "::1", "db"].includes(host);
}

function sslOption(connectionString: string | undefined) {
  const mode = process.env.DB_SSL?.trim().toLowerCase();
  const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n");
  if (mode === "disable") return false;
  if (ca || mode === "verify-full") {
    if (!ca) throw new Error("DB_SSL=verify-full needs DATABASE_CA_CERT (the server's CA certificate in PEM format).");
    return { ca, rejectUnauthorized: true };
  }
  if (mode === "require") return "require" as const;
  return connectionString && !isLocalHost(connectionString) ? ("require" as const) : false;
}

export const dbSsl = sslOption(url);

export const sql =
  globalForDb.sql ??
  postgres(url || "postgres://moodhabit:moodhabit@localhost:5432/moodhabit", {
    ssl: dbSsl,
    // Serverless: many small instances, each with a few connections, released quickly when idle,
    // so a traffic spike doesn't exhaust Supabase's pooler connection limit.
    max: Number(process.env.DB_POOL_MAX) || (process.env.VERCEL ? 3 : 5),
    idle_timeout: 20,
    connect_timeout: 10,
    // Supabase's transaction pooler (port 6543) doesn't support prepared statements
    prepare: !url?.includes(":6543"),
  });

if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;
