-- Schema works on plain Postgres (local) and Supabase (prod).
-- Single demo user until auth lands (see docs/PLAN.md, week 4).
create extension if not exists pgcrypto;

create table habits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default '00000000-0000-0000-0000-000000000001',
  name        text not null check (length(name) between 1 and 80),
  created_at  timestamptz not null default now()
);

create table habit_logs (
  habit_id  uuid not null references habits(id) on delete cascade,
  day       date not null,
  primary key (habit_id, day)
);

create table journal_entries (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default '00000000-0000-0000-0000-000000000001',
  day              date not null default current_date,
  body             text not null check (length(body) between 1 and 5000),
  -- filled in by the ML service; null = analysis pending
  sentiment_label  text check (sentiment_label in ('negative', 'neutral', 'positive')),
  sentiment_score  real check (sentiment_score between -1 and 1),
  emotions         jsonb,
  top_emotion      text,
  needs_support    boolean not null default false,
  model_version    text,
  created_at       timestamptz not null default now()
);

create index journal_entries_user_day on journal_entries (user_id, day desc);
create index habits_user on habits (user_id);
