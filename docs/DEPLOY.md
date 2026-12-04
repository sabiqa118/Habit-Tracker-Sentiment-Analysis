# Deploying MoodHabit

About 40 minutes, most of it waiting for builds. Everything here is on free tiers.

```
Browser ──> Vercel (Next.js) ──> Supabase (Postgres + Auth)
                  │
                  └──> Hugging Face Space (FastAPI + models), protected by ML_API_KEY
```

Before you start, finish [SUPABASE.md](SUPABASE.md) so sign-in works locally.

## 1. Make a secret key for the ML service

The ML service will be on a public URL, so the web app proves who it is with a shared key.
In PowerShell:

```powershell
-join ((48..57) + (97..122) | Get-Random -Count 40 | % {[char]$_})
```

Copy the result into your password manager as **ML_API_KEY**. You'll paste it in two places.

## 2. ML service on Hugging Face Spaces

1. Sign in at [huggingface.co](https://huggingface.co) → your avatar → **New Space**.
2. Name `moodhabit-ml`, SDK **Docker**, template **Blank**, hardware **CPU basic (free)**, visibility **Public**.
   (Public is fine: every route except `/health` needs the key.)
3. In the Space: **Settings** → **Variables and secrets** → **New secret**: name `ML_API_KEY`, value from step 1.
4. Create a token to push with: avatar → **Settings** → **Access Tokens** → **Create new token**, type **Write**.
5. Push only the `ml/` folder to the Space. From the repo root:

   ```powershell
   git remote add space https://huggingface.co/spaces/<your-hf-username>/moodhabit-ml
   git push space "$(git subtree split --prefix ml main):main" --force
   ```

   When asked for a password, paste the **token**, not your Hugging Face password.
   `--force` is fine here: it only replaces the starter README the Space was created with.

6. Open the Space's **Logs** tab. The first build takes 10–15 minutes (PyTorch plus about 1 GB of models).
7. When it says *Running*, check `https://<your-hf-username>-moodhabit-ml.hf.space/health` in a browser.
   It should show `"backend":"transformers"`.

Later, when you change anything in `ml/`, push again with the same `git push space ...` command.

> Free Spaces go to sleep after a couple of days without traffic, and waking takes about a minute.
> The app handles this: entries save immediately, the crisis check still runs in the web app, and
> entries are analyzed on a later visit once the Space is awake.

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
   | `ML_URL` | `https://<your-hf-username>-moodhabit-ml.hf.space` (no trailing slash) |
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
- [ ] Save an entry: it shows how it reads. If the Space was asleep, wait a minute and reload.
- [ ] The ML service refuses strangers. This should return **401**:
      ```powershell
      Invoke-WebRequest -Method Post -Uri "https://<your-hf-username>-moodhabit-ml.hf.space/analyze" -ContentType "application/json" -Body '{"text":"hi"}'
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
| Someone uses the ML service for free | `ML_API_KEY` on every route except `/health` (tested) |
| Someone floods the app with entries | 5 entries a minute and 50 a day per account; 30 habits max |
| Demo visitors change the shared demo | The demo is read-only (403 on every write) |
| The ML service is asleep when someone writes about a crisis | The same crisis check runs in the web app; CI keeps both pattern lists identical |
