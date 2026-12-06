# Load test

Run on Dec 6, 2026 with [autocannon](https://github.com/mcollina/autocannon) (`ops/loadtest.sh`)
against a local production build: one Next.js server, one FastAPI worker, local PostgreSQL,
on a **2-CPU machine**. Each run lasted 15 seconds.

| Endpoint | Concurrent connections | Requests/s | p50 | p99 | Errors |
|---|---:|---:|---:|---:|---:|
| `GET /api/health` (database ping) | 100 | 751 | 125 ms | 296 ms | 0 |
| `GET /api/habits` | 100 | 915 | 101 ms | 229 ms | 0 |
| `GET /api/insights` (cached) | 100 | 517 | 190 ms | 285 ms | 0 |
| `GET /api/insights` (cached) | 500 | 582 | 832 ms | 1146 ms | 0 |
| ML `POST /insights` (uncached statistics, 3 habits × 30 days) | 10 | 88 | 110 ms | 172 ms | 0 |
| ML `POST /analyze` (VADER baseline) | 50 | 1116 | 43 ms | 81 ms | 0 |

## What this means

- **The web app scales sideways.** One instance served 500–900 requests per second without a
  single error; at 500 simultaneous connections requests got slower (p99 ≈ 1.1 s) but none failed.
  On Vercel, more instances start automatically under load.
- **The ML service is the bottleneck, on purpose.** It's capped at one Cloud Run instance with one
  vCPU to keep costs at zero. Uncached statistics run at ~88 per second per core, which is why the
  insights are cached per user and only recomputed when that user's data changes (1 ML call for
  5 page loads in testing).
- **RoBERTa wasn't measurable here** (this sandbox can't download the models). A RoBERTa-base
  forward pass on one CPU core typically takes on the order of 50–150 ms per short text, and each
  entry runs two models, so expect a few entries per second per instance. A burst of thousands of
  saves would queue: entries are still saved immediately, the crisis check still runs, and analysis
  catches up on later visits. Raising `--max-instances` scales this linearly, at a cost.
- **The database connection limit** was the other risk: each serverless instance now opens at most
  3 pooled connections and releases them after 20 s idle, so dozens of instances fit within
  Supabase's pooler limit.

## Not covered

Real network latency (Vercel → Supabase in another data centre adds ~1–5 ms per query in the
same region), RoBERTa inference, sign-in emails, and Supabase's own rate limits. A staging copy
on the real infrastructure would be the next step before a launch with real traffic.
