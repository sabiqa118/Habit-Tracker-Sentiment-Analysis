-- MoodHabit on Supabase: per-user security.
-- Run in the Supabase SQL editor AFTER db/init/001_schema.sql and db/init/002_seed.sql.
-- Safe to run more than once.
--
-- Why this matters: the publishable key (formerly "anon key") is public by design, and
-- Supabase exposes every table in the public schema through its REST API. Without Row
-- Level Security, anyone holding that key could read every journal entry. With RLS on and
-- the policies below, a signed-in user can only ever touch their own rows, and an
-- anonymous caller gets nothing.
--
-- The Next.js server connects with the database owner role, which bypasses RLS, so the
-- app's own queries are protected by the `user_id = <signed-in user>` filters in every
-- API route. RLS is the second lock, and the one that protects the public REST API.

-- 1. New rows belong to whoever is signed in (the demo default was only for local dev)
alter table public.habits          alter column user_id set default auth.uid();
alter table public.journal_entries alter column user_id set default auth.uid();

-- 2. Row Level Security
alter table public.habits          enable row level security;
alter table public.habit_logs      enable row level security;
alter table public.journal_entries enable row level security;

drop policy if exists "Users manage their own habits" on public.habits;
create policy "Users manage their own habits" on public.habits
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage logs of their own habits" on public.habit_logs;
create policy "Users manage logs of their own habits" on public.habit_logs
  for all to authenticated
  using (exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid())))
  with check (exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid())));

drop policy if exists "Users manage their own entries" on public.journal_entries;
create policy "Users manage their own entries" on public.journal_entries
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- No policies for the anon role (publishable key, not signed in) on purpose: zero rows.

-- 3. Deleting an account deletes its data (habit_logs go with their habits)
create or replace function public.delete_user_data()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.journal_entries where user_id = old.id;
  delete from public.habits where user_id = old.id;
  return old;
end;
$$;

drop trigger if exists on_auth_user_deleted on auth.users;
create trigger on_auth_user_deleted
  after delete on auth.users
  for each row execute function public.delete_user_data();
