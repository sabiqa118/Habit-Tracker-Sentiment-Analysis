import { NextResponse } from "next/server";
import { authorize } from "@/lib/auth";
import { sql } from "@/lib/db";
import { analyze } from "@/lib/ml";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await authorize({ write: false });
  if ("error" in auth) return auth.error;

  const entries = await sql`
    select id, day::text, body, sentiment_label, sentiment_score, top_emotion, needs_support, created_at
    from journal_entries
    where user_id = ${auth.viewer.userId}
    order by day desc, created_at desc
    limit 20
  `;
  return NextResponse.json(entries);
}

export async function POST(req: Request) {
  const auth = await authorize({ write: true });
  if ("error" in auth) return auth.error;

  const { body } = await req.json().catch(() => ({}));
  const text = typeof body === "string" ? body.trim() : "";
  if (!text || text.length > 5000) {
    return NextResponse.json({ error: "Entry must be 1-5000 characters" }, { status: 400 });
  }

  const a = await analyze(text);

  const [entry] = await sql`
    insert into journal_entries
      (user_id, body, sentiment_label, sentiment_score, emotions, top_emotion, needs_support, model_version)
    values (
      ${auth.viewer.userId}, ${text},
      ${a?.sentiment.label ?? null}, ${a?.sentiment.score ?? null},
      ${a ? sql.json(a.emotions) : null}, ${a?.top_emotion ?? null},
      ${a?.needs_support ?? false}, ${a?.model_version ?? null}
    )
    returning id, day::text, body, sentiment_label, sentiment_score, top_emotion, needs_support, created_at
  `;

  return NextResponse.json({ entry, analysis: a, analyzed: a !== null }, { status: 201 });
}
