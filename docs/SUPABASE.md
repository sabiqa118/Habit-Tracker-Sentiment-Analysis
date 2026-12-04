# Setting up Supabase (sign-in + database)

About 20 minutes. Without this the app runs in **local mode**: no sign-in, and everything
belongs to the demo user. That's still what Docker and CI use by default.

## 1. Create the project

1. Go to [supabase.com](https://supabase.com), sign in and click **New project**.
2. Name it `moodhabit`. Pick the region closest to you (Frankfurt, `eu-central-1`, if you're in Germany).
3. Choose a database password and **save it in your password manager**. You'll need it in step 4.

## 2. Create the tables and the security rules

Open **SQL Editor** → **New query**. Paste in each file below, click **Run**, then do the next one.
**The order matters.**

| # | File | What it does |
|---|------|--------------|
| 1 | `db/init/001_schema.sql` | Tables: habits, habit_logs, journal_entries |
| 2 | `db/init/002_seed.sql` | 30 days of demo data for the "Try the demo" account |
| 3 | `db/supabase/001_auth.sql` | Row Level Security + deleting data when an account is deleted |

Check: in **Table Editor**, each of the three tables should no longer show the "RLS disabled" warning.

## 3. Tell Supabase where sign-in links should go

**Authentication** → **URL Configuration**:

- **Site URL:** `http://localhost:3000`
- **Redirect URLs:** add `http://localhost:3000/auth/callback`

(In week 5 you'll add the live Vercel address here too.)

## 4. Copy three values into `.env`

In the repo root, create a file called `.env` (it's already in `.gitignore`, so it won't be committed):

```env
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
DATABASE_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
```

Where to find them:

- **SUPABASE_URL** and **SUPABASE_PUBLISHABLE_KEY:** **Project Settings** → **API Keys**. Use the
  *publishable* key (`sb_publishable_…`). The older "anon" key still works but is being retired.
  Never use the *secret* key here.
- **DATABASE_URL:** click **Connect** at the top of the dashboard → **Transaction pooler** (port 6543).
  Replace `[YOUR-PASSWORD]` with your database password. If the password contains special characters,
  URL-encode them: `@` → `%40`, `#` → `%23`, `/` → `%2F`, `?` → `%3F`.

> You can skip `DATABASE_URL` to keep your data in the local Docker database and only use Supabase
> for sign-in. That works for development, but the RLS rules then don't apply (they live in Supabase).

## 5. Run it and sign in

```powershell
docker compose up --build -d
```

Open http://localhost:3000. You should now see the **sign-in page** instead of the journal.

1. Enter **the email address you use for your Supabase account** (see the note below).
2. Open the email **in the same browser** and click the link. You land in your own, empty journal.
3. Add a habit and an entry. They belong only to you.
4. Sign out, click **Look around the demo first**, and check the demo data is there and read-only.

> **Why your Supabase email?** Supabase's built-in email service only sends to members of your
> Supabase organisation, and only about 2 emails per hour. That's fine for development. For real
> users you connect your own email provider (week 5).

## 6. Check that users are isolated

**a) The automated test.** CI runs `db/supabase/test/rls_test.sql` on every push. It creates two users
and checks that neither can read, change, delete or insert the other's data, that a not-signed-in
caller sees nothing, and that deleting an account deletes its data.

**b) The public API is locked.** Your publishable key is public by design, so try using it like an
attacker would. In PowerShell:

```powershell
$url = "https://<project-ref>.supabase.co"
$key = "sb_publishable_..."
Invoke-RestMethod -Uri "$url/rest/v1/journal_entries?select=body" -Headers @{ apikey = $key }
```

You should get **nothing back**: an empty result, even though the demo user has 30 entries. Without
RLS, this one request would return every journal entry in the database.

**c) Two real accounts (optional).** Invite a second email address of yours to your Supabase
organisation (**Organization settings** → **Team** → **Invite**). Sign in with it in a private window:
you should see an empty journal, and nothing you add there shows up in your first account.

## Troubleshooting

| What you see | Why | Fix |
|---|---|---|
| "The sign-in email couldn't be sent" | Address isn't on your Supabase team | Use your Supabase account email, or invite the address to your team |
| "Too many sign-in links were requested" | Built-in email limit (about 2 per hour) | Wait an hour, or set up your own SMTP (week 5) |
| "That sign-in link has expired or was already used" | Link opened in a different browser, opened twice, or older than an hour | Request a new link and open it in the same browser |
| Page error, logs mention `password authentication failed` | Wrong password or unencoded special characters in `DATABASE_URL` | Re-copy the connection string; URL-encode the password |
| Still no sign-in page | `.env` not picked up | It must be in the repo root, next to `docker-compose.yml`. Run `docker compose up --build -d` again |
