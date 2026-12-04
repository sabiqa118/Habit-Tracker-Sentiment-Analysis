import type { Insight } from "./types";

export type Analysis = {
  sentiment: { label: "negative" | "neutral" | "positive"; score: number };
  emotions: Record<string, number>;
  top_emotion: string | null;
  needs_support: boolean;
  baseline_score: number;
  model_version: string;
};

const ML_URL = (process.env.ML_URL || "http://localhost:8000").replace(/\/$/, "");

/** Shared secret for the ML service (set the same ML_API_KEY on both sides in production). */
function mlHeaders(): HeadersInit {
  const key = process.env.ML_API_KEY;
  return key ? { "Content-Type": "application/json", "X-API-Key": key } : { "Content-Type": "application/json" };
}

/** Returns null if the ML service is down, so the entry is still saved. */
export async function analyze(text: string): Promise<Analysis | null> {
  try {
    const res = await fetch(`${ML_URL}/analyze`, {
      method: "POST",
      headers: mlHeaders(),
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`ML service returned ${res.status}`);
    return (await res.json()) as Analysis;
  } catch (err) {
    console.error("analyze failed:", err);
    return null;
  }
}

export type StatsDay = { day: string; score: number; emotions: Record<string, number> };
type StatsHabit = { id: string; name: string; logged: string[] };

/** Habit vs mood comparisons with confidence ranges. Returns null if the ML service is down. */
export async function computeInsights(days: StatsDay[], habits: StatsHabit[]): Promise<Insight[] | null> {
  try {
    const res = await fetch(`${ML_URL}/insights`, {
      method: "POST",
      headers: mlHeaders(),
      body: JSON.stringify({ days, habits }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`ML service returned ${res.status}`);
    return ((await res.json()) as { insights: Insight[] }).insights;
  } catch (err) {
    console.error("computeInsights failed:", err);
    return null;
  }
}
