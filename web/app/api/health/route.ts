import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Uptime check for monitoring (.github/workflows/uptime.yml). Public, returns no data:
 * only whether the app is up and can reach its database. Doesn't call the ML service,
 * so frequent checks don't keep waking it up (and billing CPU time).
 */
export async function GET() {
  const started = Date.now();
  try {
    await Promise.race([
      sql`select 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 5000)),
    ]);
    return NextResponse.json({ status: "ok", database: "ok", ms: Date.now() - started });
  } catch (err) {
    console.error("health check: database unreachable:", err instanceof Error ? err.message : err);
    return NextResponse.json({ status: "degraded", database: "unreachable" }, { status: 503 });
  }
}
