# Build plan: 6 weeks, ~8–10 h/week

Each week ends with something you can show. If a week slips, cut its stretch
items, not the "done when" line.

**Status:** all six weeks of code done. Left to do in your own accounts: the deploy
steps in docs/DEPLOY.md, then the live link in the README and the repo's About section.

---

## Week 1: Run it, own it, ship the repo

**Goal:** the app runs on your machine and the repo is public on GitHub.

- [ ] `docker compose up --build` and click through: add a habit, check it off, write an entry
- [ ] Read every file once. You should be able to explain each one in an interview
- [ ] `git init`, first commit, push to GitHub, make sure CI goes green
- [ ] Write 10 journal entries of your own and look at the scores. Note any that feel wrong

**Done when:** a stranger can clone the repo, run one command and see the dashboard.

**Talking point:** "Three services, one `docker compose up`, CI on every push."

---

## Week 2: Prove the ML part

**Goal:** real numbers showing the transformer beats the baseline on journal-style text.

- [ ] Run `python eval/evaluate.py` with `USE_TRANSFORMERS=1` and record the RoBERTa row
- [ ] Grow `eval/journal_labeled.csv` from 22 to ~150 rows. Label them yourself, balanced
      across negative, neutral and positive. Include the hard cases: sarcasm ("great, another
      Monday"), mixed days ("gym was good but work was awful") and negation ("not bad at all")
- [ ] Add a confusion matrix to the eval output
- [ ] Put the results table and 3–4 interesting disagreements in the README

**Done when:** the README has an eval table with both rows filled and a short "what I learned".

**Talking point:** "VADER gets X% and RoBERTa gets Y% on journal text. Here's where the rules break."

**Stretch:** fine-tune `distilroberta-base` on your labeled set plus a public dataset
(e.g. GoEmotions) and add it as a third row. Only keep it if it actually wins.

---

## Week 3: Make the insights honest

**Goal:** insights that a data scientist wouldn't laugh at.

- [ ] Show uncertainty: a bootstrap confidence interval or a Welch t-test p-value per habit.
      Hide or grey out habits where the interval crosses zero
- [ ] Lagged effects: does doing a habit *yesterday* predict mood *today*? (sleep often shows up here)
- [ ] Emotion breakdown per habit ("Workout days: more joy, less anger"), using the stored `emotions` JSON
- [ ] Unit-test the insight maths on a small fixed dataset with known answers

**Done when:** each insight shows its effect size, sample size and confidence, and the seed
data still surfaces Workout and Sleep but not Reading.

**Talking point:** "I didn't want the app claiming patterns that were just noise."

---

## Week 4: Real users (Supabase)

**Goal:** sign-up works and every user sees only their own data.

- [ ] Create a Supabase project and run `db/init/001_schema.sql` in the SQL editor (not the seed)
- [ ] Add Supabase Auth (email magic link) using `@supabase/ssr` in Next.js
- [ ] Replace `DEMO_USER` with the signed-in user's id in every route. The queries already
      filter by `user_id`, so this is a small change, but check every route
- [ ] Add a foreign key from `user_id` to `auth.users(id)` and enable Row Level Security
      with "owner only" policies. The web app connects as a privileged Postgres role, so RLS
      is defence in depth here; the `user_id` filters in the routes are what protect the data.
      Say so in the README
- [ ] Keep the seeded demo user for a "Try the demo" button

**Done when:** two test accounts can't see each other's habits or entries.

**Talking point:** "Auth, per-user data isolation and RLS, and I can explain which layer does what."

---

## Week 5: Deploy

**Goal:** a live URL on your CV.

- [x] ML service → Google Cloud Run (scales to zero, max 1 instance). Hugging Face Docker Spaces
      became PRO-only in July 2026, and the models need ~1.5 GB, more than most free hosts offer
- [ ] Web → Vercel. Set `DATABASE_URL` (Supabase pooler, port 6543), `ML_URL` and `ML_API_KEY`
- [x] Handle cold starts: entries save when the ML call fails; `POST /api/entries/reanalyze` catches up later
- [x] Protect the ML endpoint with a shared secret header (`ML_API_KEY`)
- [x] Rate limits counted in the database (5 entries/minute, 50/day, 30 habits)
- [x] Crisis check also runs in the web app when the ML service is unreachable
- [x] Keep the demo fresh: shift the demo account's dates so the 30-day view never empties
- [ ] Add the live URL to Supabase Auth's Site URL and Redirect URLs, and set `SITE_URL` on Vercel
- [ ] Optional: custom SMTP (e.g. Brevo) so sign-in emails reach anyone, not just your Supabase team

**Done when:** you can sign in on the live site from your phone and see your entry get analyzed.

**Talking point:** "Next.js on Vercel, FastAPI on Cloud Run, Postgres on Supabase, and it degrades
gracefully while the model service is starting up."

---

## Week 6: Polish and tell the story

**Goal:** the repo sells itself in 30 seconds.

- [ ] README: GIF or screenshot at the top, live demo link, architecture diagram, eval table
- [ ] Better charts (mood trend with 7-day rolling average, per-habit bars)
- [ ] Mobile layout pass
- [ ] Pin the repo on GitHub, add it to your CV with one line of impact
      ("Built and deployed an NLP habit journal: RoBERTa sentiment and emotion analysis, Y% accuracy vs X% baseline")
- [ ] Short LinkedIn or blog post: what you built, one chart, one thing that surprised you

**Done when:** you'd be happy for a hiring manager to open the repo cold.

---

## Stretch ideas (after week 6, pick one)

- **Weekly summary:** an LLM writes a short, neutral recap from the *aggregated* stats, not raw
  entries ("You worked out 4 times; those days averaged +0.4 mood")
- **Better safety check:** add a small classifier *alongside* the keyword rules. Never remove the
  rules, and keep it high-recall. It shows support resources, not AI counselling
- **Background analysis:** queue entries and analyze them asynchronously instead of in the request
- **Model monitoring:** log score distributions per `model_version` so you can spot drift after
  a model swap

## Ground rules

- Never send raw journal text to a third-party LLM without saying so clearly in the UI.
  It's private writing
- Insights are correlations in one person's data. The UI says so; keep it that way
