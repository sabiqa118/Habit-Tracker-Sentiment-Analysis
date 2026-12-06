# Deploying MoodHabit

About 40 minutes, most of it waiting for builds. Vercel and Supabase are free; Google Cloud Run
has a monthly free allowance that a portfolio demo stays well inside (details in step 2).

```
Browser ──> Vercel (Next.js) ──> Supabase (Postgres + Auth)
                  │
                  └──> Google Cloud Run (FastAPI + models), protected by ML_API_KEY
```

> Why not Hugging Face Spaces? Since July 2026, Docker Spaces need a paid PRO plan, and the
> models need about 1.5 GB of memory, more than most free hosts (512 MB) give you.

Before you start, finish [SUPABASE.md](SUPABASE.md) so sign-in works locally.

## 1. Make a secret key for the ML service

The ML service will be on a public URL, so the web app proves who it is with a shared key.
In PowerShell:

```powershell
-join ((48..57) + (97..122) | Get-Random -Count 40 | % {[char]$_})
```

Copy the result into your password manager as **ML_API_KEY**. You'll paste it in two places.

## 2. ML service on Google Cloud Run

You do all of this in the browser; nothing to install.

**a) Project, billing and a safety net**

1. Go to [console.cloud.google.com](https://console.cloud.google.com), sign in, and create a project
   called `moodhabit`. Note its **Project ID** (shown under the name, e.g. `moodhabit-473212`).
2. Google asks you to set up a billing account with a card. New accounts also get free trial credit.
   Cloud Run's free allowance (CPU, memory and requests per month) covers a demo that people try
   now and then, and the service scales to zero when nobody uses it.
3. **Set a budget alert before deploying:** search for **Budgets & alerts** → **Create budget** →
   amount **€5**, alerts at 50%, 90% and 100%. Google then emails you long before anything adds up.
   A budget sends alerts but doesn't stop spending, which is why the deploy command below also caps
   the service at a single instance.

**b) Deploy from Cloud Shell**

Click the **Activate Cloud Shell** icon (`>_`, top right). A terminal opens at the bottom of the page.
Paste these lines one at a time, replacing `PROJECT_ID` and `YOUR_ML_API_KEY`:

```bash
gcloud config set project PROJECT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
gcloud config set builds/timeout 1800

git clone https://github.com/sabiqa118/Habit-Tracker-Sentiment-Analysis.git
cd Habit-Tracker-Sentiment-Analysis

gcloud run deploy moodhabit-ml \
  --source ml \
  --region europe-west1 \
  --memory 2Gi --cpu 1 \
  --min-instances 0 --max-instances 1 \
  --timeout 120 \
  --allow-unauthenticated \
  --set-env-vars ML_API_KEY=YOUR_ML_API_KEY
```

- If it asks to create an Artifact Registry repository, answer **Y**.
- The build takes 10–15 minutes (PyTorch plus about 1 GB of models). `builds/timeout 1800` gives it 30
  minutes instead of the default 10.
- `--allow-unauthenticated` only means Google doesn't add its own login in front; your `ML_API_KEY`
  still protects every route except `/health`.
- `europe-west1` (Belgium) is close to Frankfurt and in Google's cheapest price tier.
- Storing the ~1.5 GB image in Artifact Registry may cost a few cents a month beyond its free storage.

At the end it prints a **Service URL** like `https://moodhabit-ml-abc123-ew.a.run.app`. Open
`<Service URL>/health` in your browser. The first request takes up to a minute while the service starts
and loads the models; then it should show `"backend":"transformers"`.

**Updating later:** in Cloud Shell, `cd Habit-Tracker-Sentiment-Analysis && git pull`, then run the
same `gcloud run deploy` command again.

> With `--min-instances 0` the service shuts down when idle, so the first visitor after a quiet spell
> waits while it starts. The app handles this: entries save immediately, the crisis check still runs
> in the web app, and entries are analyzed on a later visit.

## 3. Web app on Vercel

1. Sign in at [vercel.com](https://vercel.com) with GitHub → **Add New…** → **Project** → import
   `Habit-Tracker-Sentiment-Analysis`.
2. **Root Directory:** click **Edit** and choose `web`. Framework is detected as Next.js.
3. **Environment Variables**, add all six:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Supabase **Transaction pooler** string (port 6543), same as your `.env` |
   | `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` |
   | `ML_URL` | the Cloud Run **Service URL** from step 2 (no trailing slash) |
   | `ML_API_KEY` | the key from step 1 |
   | `SITE_URL` | leave for now; you'll set it in step 4 |

4. Click **Deploy**. When it's done, copy the address (e.g. `https://moodhabit-xyz.vercel.app`).
   Go to **Settings** → **Environment Variables**, set `SITE_URL` to that address, then
   **Deployments** → **⋯** → **Redeploy**.
5. Optional but worth it: **Settings** → **Functions** → **Function Region**, pick the one closest
   to your Supabase region (Frankfurt, `fra1`, for `eu-central-1`). Every page makes several database
   queries, and having both in the same region saves about 100 ms per query.

## 4. Tell Supabase about the live address

Supabase dashboard → **Authentication** → **URL Configuration**:

- **Site URL:** your Vercel address
- **Redirect URLs:** add `https://<your-app>.vercel.app/auth/callback` (keep the localhost one for development)

## 5. Check it

- [ ] The live site shows the sign-in page.
- [ ] **Look around the demo first** shows 30 days of data, with Sleep and Workout highlighted.
- [ ] Sign in with your Supabase account email. The link from the email opens your journal.
- [ ] Save an entry: it shows how it reads. If the ML service was asleep, wait a minute and reload.
- [ ] The ML service refuses strangers. This should return **401**:
      ```powershell
      Invoke-WebRequest -Method Post -Uri "<Service URL>/analyze" -ContentType "application/json" -Body '{"text":"hi"}'
      ```
- [ ] The database refuses strangers (from SUPABASE.md step 6b): returns nothing.
- [ ] Add the live link to the repo's **About** section and the top of the README.

## 6. Optional: sign-in emails for anyone

Supabase's built-in email only reaches members of your Supabase team (about 2 emails an hour).
That's enough for a portfolio: recruiters use the demo. If you want real users to sign up:

1. Create a free account with an email provider such as Brevo and verify a sender address.
2. Supabase → **Authentication** → **Emails** → **SMTP Settings** → **Enable custom SMTP**,
   and paste the provider's SMTP host, port, user and password.
3. **Authentication** → **Rate Limits**: raise the email limit to what you need.

## What's protecting what

| Risk | Protection |
|---|---|
| Someone reads other users' journals through Supabase's public API | Row Level Security (tested in CI) |
| A signed-in user reads or changes someone else's data through the app | Every API route filters by the signed-in user's id |
| Someone uses the ML service on your bill | `ML_API_KEY` on every route except `/health` (tested); max 1 instance; budget alert |
| Someone floods the app with entries | 5 entries a minute and 50 a day per account; 30 habits max |
| Demo visitors change the shared demo | The demo is read-only (403 on every write) |
| The ML service is starting up when someone writes about a crisis | The same crisis check runs in the web app; CI keeps both pattern lists identical |

## 7. Security and operations hardening

Do these once; [SECURITY.md](../SECURITY.md) explains what each one protects.

**a) Supabase: refuse unencrypted database connections.** Project Settings → Database →
SSL Configuration → turn on **Enforce SSL on incoming connections**. The database restarts for a
few seconds. The app already connects with TLS, so nothing else changes.
*Optional, stronger:* download the **SSL certificate** from the same section and add its contents
as `DATABASE_CA_CERT` in Vercel. The server's identity is then verified too. If the app can't
connect afterwards, remove the variable again (it stays encrypted either way).

**b) Supabase: create the insights cache table.** SQL Editor → run `db/init/003_insights_cache.sql`.

**c) GitHub: secrets for the nightly backup.** Repo → Settings → Secrets and variables → Actions →
**New repository secret**:
- `BACKUP_DATABASE_URL`: Supabase **Connect** → **Session pooler** string (port **5432**, not 6543),
  with your password, and `?sslmode=require` added at the end.
- `BACKUP_PASSPHRASE`: a long random passphrase. **Save it in your password manager**: without it
  the backups can't be opened.

Then Actions → **Nightly backup** → **Run workflow** once to check it works.

**d) GitHub: variables for the uptime check.** Same page → **Variables** tab → New variable:
- `SITE_URL` = your Vercel address, e.g. `https://habit-tracker-sentiment-analysis.vercel.app`
- `ML_URL` = your Cloud Run service URL

Then Actions → **Uptime check** → **Run workflow** once.

**e) Cloud Run: redeploy the ML service** so it uses the pinned model versions and offline mode:
Cloud Shell → `cd Habit-Tracker-Sentiment-Analysis && git pull` → run the same `gcloud run deploy`
command as in section 2.

> GitHub pauses scheduled workflows in public repositories after 60 days without any commits.
> If that happens, GitHub emails you; one click in the Actions tab turns them back on.

