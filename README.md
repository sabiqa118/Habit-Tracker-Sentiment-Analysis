# MoodHabit

**A habit journal that learns which habits actually improve your mood.**

Check off your habits, write a few lines about your day, and MoodHabit runs NLP
models on each entry (sentiment + emotion). Over time it compares your mood on
days you did a habit with days you didn't, and tells you what's working.

> Screenshot / GIF goes here (week 6)  ·  Live demo: _coming in week 5_

## How it works

```mermaid
flowchart LR
    U[Browser] --> W["Next.js app<br/>UI + API routes"]
    W -->|SQL| D[("Postgres<br/>local / Supabase")]
    W -->|POST /analyze| M["FastAPI ML service"]
    M --> R["RoBERTa<br/>sentiment"]
    M --> E["DistilRoBERTa<br/>emotions"]
    M --> V["VADER<br/>baseline"]
    M --> S["Safety check"]
```

1. You save a journal entry. The Next.js API route sends the text to the ML service.
2. The ML service returns a sentiment score (−1 to +1), emotion probabilities,
   a VADER baseline score, and a `needs_support` flag.
3. The entry and its scores are stored in Postgres. If the ML service is down,
   the entry is still saved and simply marked as not analyzed.
4. `/api/insights` sends your daily mood and habit history to the ML service, which
   compares mood on days you kept each habit with days you didn't, both on the same
   day and the day after (`ml/app/insights.py`).

**Not overclaiming.** Each difference gets a bootstrap confidence interval, and a
habit is only highlighted when the whole interval is above or below zero. Because
every habit adds two comparisons, the intervals are Bonferroni-corrected: with 3
habits each one is a 99.2% interval, so across all of them the chance of a false
alarm stays around 5%. In the demo data this matters: without the correction, Sleep
showed a "next-day effect" that was pure chance. If the ML service is down, the app
falls back to plain averages and says that ranges are unavailable.

**Accounts:** sign-in is a magic link via Supabase Auth, and every API route only reads
and writes the signed-in user's rows. Because Supabase's public key ships to every browser
and Supabase exposes tables through a REST API, the database also enforces Row Level
Security, so even a direct API call can only reach your own data. A CI test proves two users
can't see or change each other's data. Visitors can browse a read-only demo account without
signing up. Without Supabase settings the app runs in local mode with no sign-in
([docs/SUPABASE.md](docs/SUPABASE.md)).

**Safety:** if an entry looks like it describes a crisis, the app doesn't respond
with an upbeat AI message. It shows a calm card with helpline resources instead.
The check is deliberately simple and high-recall (`ml/app/safety.py`).

## Repo structure

```
moodhabit/
├── docker-compose.yml          # db + ml + web, one command
├── .env.example                # optional overrides; Supabase/Spaces URLs for prod
├── .github/workflows/ci.yml    # pytest, eval, typecheck, build, schema load
│
├── web/                        # Next.js 15 (App Router, TypeScript)
│   ├── app/
│   │   ├── page.tsx            # dashboard (redirects to /login when signed out)
│   │   ├── login/page.tsx      # magic-link sign-in + "Try the demo"
│   │   ├── auth/               # login, callback, demo, signout route handlers
│   │   ├── layout.tsx
│   │   ├── globals.css
│   │   └── api/
│   │       ├── entries/route.ts            # GET recent, POST new (calls ML service)
│   │       ├── habits/route.ts             # GET with streaks, POST new habit
│   │       ├── habits/[id]/toggle/route.ts # check/uncheck today
│   │       └── insights/route.ts           # habit vs mood comparison + 30-day trend
│   ├── components/Dashboard.tsx  # journal, habits, 30-day ledger, entries, support card
│   ├── middleware.ts           # refreshes the Supabase session on each request
│   ├── lib/
│   │   ├── auth.ts             # who is asking: signed-in user, read-only demo, or local mode
│   │   ├── supabase.ts         # server-side Supabase client
│   │   ├── db.ts               # postgres.js client (works with Supabase pooler too)
│   │   ├── ml.ts               # typed client for the ML service, fails soft
│   │   └── types.ts
│   └── Dockerfile              # standalone Next.js build
│
├── ml/                         # FastAPI + Hugging Face Transformers
│   ├── app/
│   │   ├── main.py             # /health, /analyze
│   │   ├── models.py           # RoBERTa sentiment, DistilRoBERTa emotions, VADER fallback
│   │   ├── insights.py         # bootstrap intervals, next-day effects, Bonferroni
│   │   └── safety.py           # crisis keyword check
│   ├── eval/
│   │   ├── evaluate.py         # accuracy + macro-F1, baseline vs transformer
│   │   └── journal_labeled.csv # hand-labeled journal entries
│   ├── tests/                  # API, safety and statistics tests
│   ├── scripts/download_models.py  # bakes models into the Docker image
│   ├── requirements.txt        # prod (incl. torch, CPU build in Docker)
│   ├── requirements-dev.txt    # tests/CI (no torch)
│   └── Dockerfile
│
├── db/
│   ├── init/
│   │   ├── 001_schema.sql      # habits, habit_logs, journal_entries
│   │   └── 002_seed.sql        # 30 days of demo data with a built-in pattern
│   └── supabase/
│       ├── 001_auth.sql        # Row Level Security + account-deletion cleanup
│       └── test/               # auth stub + isolation test run in CI
│
└── docs/
    ├── PLAN.md                 # 6-week build plan
    └── SUPABASE.md             # setting up sign-in and the hosted database
```

## Run it

**Everything in Docker** (first build downloads the models, ~1 GB, a few minutes):

```bash
docker compose up --build
# web  → http://localhost:3000
# ml   → http://localhost:8000/docs  (interactive API docs)
```

On a slow laptop or connection, skip the transformers and use the VADER baseline:

```bash
USE_TRANSFORMERS=0 PRELOAD_MODELS=0 docker compose up --build
```

**Local dev without Docker for the apps** (Postgres still from compose):

```bash
docker compose up db -d

cd ml && python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt            # or requirements-dev.txt + USE_TRANSFORMERS=0
uvicorn app.main:app --reload --port 8000

cd web && npm install && npm run dev       # defaults point at localhost:5432 and :8000
```

The seed data is built so that **Workout** and **Sleep 8h** improve mood and
**Read 20 min** doesn't. The insights panel should show the first two with a
clear positive difference and Reading near zero. That's a quick sanity check
that the pipeline works.

## Tests and evaluation

```bash
cd ml && USE_TRANSFORMERS=0 pytest -q
cd ml && python eval/evaluate.py          # add USE_TRANSFORMERS=0 for baseline only
cd web && npm run typecheck
```

### Does the transformer actually help?

I hand-labeled 120 short journal entries (negative, neutral, positive) and tagged each
with the kind of language it uses. Then I ran both models on the same set
(`ml/eval/evaluate.py`, full output in [`ml/eval/RESULTS.md`](ml/eval/RESULTS.md)).

| System | Accuracy | Macro-F1 |
|---|---:|---:|
| VADER (rule-based baseline) | 0.608 | 0.605 |
| RoBERTa (`cardiffnlp/twitter-roberta-base-sentiment-latest`) | **0.792** | **0.787** |

The overall number hides where the gap really is:

| Kind of entry | Example | Entries | VADER | RoBERTa |
|---|---|---:|---:|---:|
| Plain | "Failed the quiz I studied for." | 57 | 0.77 | 0.89 |
| Negation | "Not a single panic moment today." | 23 | 0.57 | 0.83 |
| Understated | "Today was a bit much." | 15 | 0.40 | 0.73 |
| Mixed | "Passed the exam but I'm too drained to care." | 17 | 0.59 | 0.76 |
| Sarcasm | "Fantastic, my laptop died right before saving." | 8 | 0.00 | 0.12 |

**What I learned**

- **VADER reads words, RoBERTa reads sentences.** VADER scores "Got the internship offer!!"
  and "My code finally compiled" as neutral because none of the words are in its sentiment
  dictionary. RoBERTa gets both right from context.
- **Negation and understatement are where the transformer earns its place.** Journal
  writing is full of "couldn't", "not my day" and "could have gone better". VADER only gets
  4 in 10 understated entries right; RoBERTa gets 7.
- **Neither model handles sarcasm.** 1 in 8 for RoBERTa, 0 for VADER. "Fantastic, my laptop
  died" still looks positive to both. Fixing this would need fine-tuning on sarcastic
  journal text, so for now it's a known limitation rather than something I hid.
- **RoBERTa's main mistake is calling negative days positive** (8 of 49), usually mixed or
  sarcastic entries that start with a positive word.

**Caveats:** 120 entries is a small set, and I labeled them myself, so the numbers show
direction rather than precision. A ~10-point difference on this set is meaningful; a 2-point one
wouldn't be.

## API

| Method | Route                       | What it does |
|--------|-----------------------------|--------------|
| GET    | `/api/habits`               | Habits with `done_today` and current streak |
| POST   | `/api/habits`               | `{ name }` → new habit |
| POST   | `/api/habits/:id/toggle`    | Check or uncheck today |
| GET    | `/api/entries`              | Last 20 entries with scores |
| POST   | `/api/entries`              | `{ body }` → saves and analyzes |
| GET    | `/api/insights`             | Per-habit mood difference + 30-day trend |
| POST   | ML `:8000/analyze`          | `{ text }` → sentiment, emotions, baseline, `needs_support` |
| POST   | ML `:8000/insights`         | daily mood + habit logs → differences with confidence ranges |

## Tech

Next.js 15 · React 19 · TypeScript · PostgreSQL / Supabase · FastAPI · Hugging Face
Transformers (RoBERTa, DistilRoBERTa) · VADER · Docker · GitHub Actions

## Limitations

- Insights are correlations in one person's data, not cause and effect. The UI says so.
- Built-in Supabase email only reaches your own team, about 2 emails an hour. Real users need custom SMTP (week 5).
- The demo account's sample data is dated from the day it was loaded, so it ages out of the 30-day view (refresh planned for week 5).
- The safety check is keyword-based. It errs on the side of showing resources and is not a
  substitute for professional help.
