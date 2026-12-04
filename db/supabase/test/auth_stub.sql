-- FOR TESTS ONLY: a minimal stand-in for Supabase's auth schema, so the RLS policies
-- can be tested on plain Postgres in CI. Never run this on Supabase.
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text);

-- Same contract as Supabase: the user id comes from the request's JWT claims.
create or replace function auth.uid() returns uuid language sql stable as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;

do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;

-- Supabase grants table access to these roles by default; RLS is what limits it.
grant usage on schema public, auth to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
