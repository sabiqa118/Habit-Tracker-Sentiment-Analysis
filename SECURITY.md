# Security and operations

Journal entries are personal writing, so this project treats them as sensitive data. This page
answers the questions a reviewer would ask, including what is **not** done yet.

## Where is the data stored?

| Data | Where | Notes |
|---|---|---|
| Journal entries, habits, habit logs, insights cache | Supabase Postgres, Frankfurt (EU) | Only the server reaches it; RLS blocks Supabase's public API |
| Accounts (email, sessions) | Supabase Auth | Magic links, no passwords stored |
| Entry text sent for analysis | Google Cloud Run, Belgium (EU) | Processed in memory and not stored or logged |
| Nightly backups | GitHub Actions artifacts, 30 days | AES-256 encrypted before upload |

Vercel stores nothing; it runs the web app and passes requests through.

## Is the data encrypted?

- **In transit, everywhere.** Browser ↔ Vercel and Vercel ↔ ML service use HTTPS (TLS 1.2+).
  Vercel ↔ database uses TLS too: `web/lib/db.ts` turns it on for every non-local database,
  because the Postgres client library doesn't by default. Supabase is set to **reject**
  unencrypted connections ("Enforce SSL on incoming connections").
  Tested against a TLS-only Postgres: `require` connects (TLS 1.3), `disable` is refused,
  and a wrong server certificate is rejected when `DATABASE_CA_CERT` is set.
- **At rest.** Supabase encrypts all stored data with AES-256.
- **Backups** are encrypted with AES-256 (gpg) before they leave the runner; the passphrase
  is a GitHub secret and is never stored next to them.

## Authentication and authorization

- Sign-in with **magic links** (Supabase Auth). The server verifies every session with
  `getUser()`, which checks the token with Supabase instead of trusting the cookie.
- **Every API route** filters by the signed-in user's id; signed-out requests get 401.
- **Row Level Security** on every table protects Supabase's public REST API: the publishable key
  is public by design, so without RLS anyone could read all entries with one request. The insights
  cache has RLS with no policies (server-only).
- **CI test** (`db/supabase/test/rls_test.sql`): two users can't read, insert, update, delete or
  move each other's data, anonymous callers see nothing, and deleting an account deletes its data.
  The test was checked to fail without the policies.
- The **demo** is read-only (403 on every write).

## Are API keys exposed?

- No secrets in the repository (checked); `.env` is git-ignored.
- `DATABASE_URL`, `ML_API_KEY` and the Supabase keys live only in Vercel and Cloud Run settings.
  The Supabase **secret** key isn't used anywhere.
- The **publishable key** is public by design; RLS is what makes that safe.
- The **ML service** requires `X-API-Key` on every route except `/health` (tested). The browser
  never calls it directly, so the key never reaches the browser.
- Improvement not done yet: move `ML_API_KEY` on Cloud Run from an environment variable into
  Secret Manager.

## XSS, injection and other vulnerabilities

| Risk | Protection | Tested |
|---|---|---|
| Cross-site scripting | React escapes all output; no `dangerouslySetInnerHTML`/`eval`; Content-Security-Policy | Saved `<script>alert()</script><img onerror=…>` as an entry in a real browser: shown as text, no script ran, 0 elements injected |
| SQL injection | Every query is a parameterized tagged template; no SQL built from strings | Saved `'); DROP TABLE habits; --`: stored as text, table intact |
| Clickjacking | `X-Frame-Options: DENY`, `frame-ancestors 'none'` | Headers checked |
| CSRF | SameSite=Lax cookies; all changes are POST; `form-action 'self'` | |
| Abuse / flooding | 5 entries/minute and 50/day per user, 30 habits max; counted in the database so it works across serverless instances | Tested: 6th fast save returns 429 |
| Vulnerable dependencies | Dependabot weekly (grouped); CI fails on high npm advisories and on any new Python advisory; torch/transformers updates must pass a real-model test with an accuracy gate (`ml-models.yml`) | `npm audit`: 0. `pip-audit`: see below |

Other headers: HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`,
`Cross-Origin-Opener-Policy`, and no `X-Powered-By`.

**Accepted risk: transformers 4.57.6.** Six advisories (PYSEC-2025-217, PYSEC-2026-2288, -2289,
-2290, -3929, -4174) all need loading an attacker-controlled model or code paths the service never
runs (Trainer, `save_pretrained`, X-CLIP conversion, LightGlue, `custom_generate`). Mitigations:
both models are **pinned to reviewed commits**, loaded with `trust_remote_code=False`, baked into
the image at build time, and the container runs with `HF_HUB_OFFLINE=1`, so nothing can be
downloaded at runtime. The 5.x upgrade comes through Dependabot; it's merged only once the real-model workflow passes (models load, sensible labels, RoBERTa accuracy ≥ 0.75), then redeployed and checked via `/health`.

**Not done yet:** an automated scan with a tool like OWASP ZAP, and a nonce-based CSP that drops
`'unsafe-inline'` for scripts.

## What happens with thousands of users?

See [docs/LOADTEST.md](docs/LOADTEST.md) for numbers. In short: one web instance handled 500–900
requests/s with no errors, and Vercel adds instances automatically. The ML service is the
bottleneck by design (one instance, for cost): insights are cached per user so it's only called
when data changes, and when it's overloaded or asleep, entries still save, the crisis check still
runs in the web app, and analysis catches up later. Database connections are capped per instance
so a spike can't exhaust Supabase's pooler.

## Backups, monitoring and disaster recovery

- **Backups:** `.github/workflows/backup.yml` runs every night: `pg_dump` of the app tables plus
  the account list, encrypted with AES-256, kept 30 days. Restore with `ops/restore.sh`
  (tested: all rows and accounts came back, RLS re-applied). The nightly run also keeps the free
  Supabase project from being paused for inactivity.
- **Monitoring:** `.github/workflows/uptime.yml` checks the app and database every hour
  (`/api/health`) and the ML service twice a day; GitHub emails on failure. Logs are in Vercel and
  Cloud Run. A Google Cloud budget alert covers costs.
- **Disaster recovery:** code and infrastructure steps are in Git (`docs/DEPLOY.md`), so the app
  can be rebuilt in about an hour. Data: create a new Supabase project, run `ops/restore.sh` with
  the latest backup, then `db/supabase/001_auth.sql`. Worst-case data loss: one day (the time
  between backups).
- **Not done yet:** error tracking with alerts on individual exceptions (e.g. Sentry), and a
  restore drill on the real infrastructure.

## Reporting a problem

Please email syedasabiqazehra015@gmail.com rather than opening a public issue.
