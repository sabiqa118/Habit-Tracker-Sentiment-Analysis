import { NextResponse } from "next/server";
import { authorize } from "@/lib/auth";
import { sql } from "@/lib/db";
import { analyze } from "@/lib/ml";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // the first call may have to wait for the ML service to start

const BATCH = 5;

/** Analyzes entries that were saved while the ML service was down. Called by the dashboard. */
export async function POST() {
  const auth = await authorize({ write: true });
  if ("error" in auth) return auth.error;
  const uid = auth.viewer.userId;

  const pending = await sql`
    select id, body from journal_entries
    where user_id = ${uid} and sentiment_label is null
    order by created_at desc
    limit ${BATCH}
  `;

  let updated = 0;
  for (const e of pending) {
    const a = await analyze(e.body);
    if (!a) break; // still down; try again next visit
    await sql`
      update journal_entries set
        sentiment_label = ${a.sentiment.label}, sentiment_score = ${a.sentiment.score},
        emotions = ${sql.json(a.emotions)}, top_emotion = ${a.top_emotion},
        needs_support = needs_support or ${a.needs_support}, model_version = ${a.model_version}
      where id = ${e.id} and user_id = ${uid}
    `;
    updated++;
  }
  return NextResponse.json({ pending: pending.length, updated });
}
