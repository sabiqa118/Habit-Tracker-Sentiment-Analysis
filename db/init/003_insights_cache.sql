-- Cache for the habit statistics (bootstrap intervals are CPU-heavy on the ML service).
-- One row per user, recomputed only when that user's entries or habit logs change.
-- Run this in the Supabase SQL editor too. Safe to run more than once.
create table if not exists insights_cache (
  user_id     uuid primary key,
  fingerprint text not null,
  payload     jsonb not null,
  computed_at timestamptz not null default now()
);

-- Server-only table: RLS on with no policies, so Supabase's public API can't read it.
alter table insights_cache enable row level security;
