-- Checks that users are isolated from each other. Run after auth_stub.sql and 001_auth.sql.
-- Every check raises an error on failure, so `psql -v ON_ERROR_STOP=1` fails the CI job.
\set ON_ERROR_STOP 1

-- Two users, one habit + one log + one entry each (inserted as the owner, bypassing RLS)
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'alice@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bob@example.com');
insert into habits (id, user_id, name) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Alice run'),
  ('bbbbbbbb-1111-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'Bob swim');
insert into habit_logs (habit_id, day) values
  ('aaaaaaaa-1111-0000-0000-000000000001', current_date),
  ('bbbbbbbb-1111-0000-0000-000000000002', current_date);
insert into journal_entries (user_id, body) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Alice private entry'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'Bob private entry');
insert into insights_cache (user_id, fingerprint, payload) values
  ('bbbbbbbb-0000-0000-0000-000000000002', 'fp', '[{"name": "Bob swim"}]');

-- Alice signed in
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub": "aaaaaaaa-0000-0000-0000-000000000001"}';

do $$ begin
  assert (select count(*) from habits) = 1, 'Alice should see exactly her 1 habit';
  assert (select count(*) from habit_logs) = 1, 'Alice should see exactly her 1 habit log';
  assert (select count(*) from journal_entries) = 1, 'Alice should see exactly her 1 entry';
  assert (select body from journal_entries) = 'Alice private entry', 'Alice sees the wrong entry';
  assert not exists (select 1 from journal_entries where user_id <> auth.uid()), 'Alice can see other users'' entries';
  assert (select count(*) from insights_cache) = 0, 'Alice can read the server-only insights cache';
end $$;

do $$ begin
  begin
    insert into journal_entries (user_id, body) values ('bbbbbbbb-0000-0000-0000-000000000002', 'written as Bob');
    raise exception 'FAIL: Alice inserted an entry for Bob';
  exception when insufficient_privilege then null;  -- RLS violation, as expected
  end;
  begin
    insert into habit_logs (habit_id, day) values ('bbbbbbbb-1111-0000-0000-000000000002', current_date - 1);
    raise exception 'FAIL: Alice logged Bob''s habit';
  exception when insufficient_privilege then null;
  end;
end $$;

do $$ declare n int; begin
  update journal_entries set body = 'hacked' where user_id = 'bbbbbbbb-0000-0000-0000-000000000002';
  get diagnostics n = row_count;
  assert n = 0, 'Alice updated Bob''s entry';
  delete from habits where id = 'bbbbbbbb-1111-0000-0000-000000000002';
  get diagnostics n = row_count;
  assert n = 0, 'Alice deleted Bob''s habit';
  begin
    update journal_entries set user_id = 'bbbbbbbb-0000-0000-0000-000000000002' where user_id = auth.uid();
    raise exception 'FAIL: Alice moved her entry into Bob''s account';
  exception when insufficient_privilege then null;
  end;
end $$;

-- New rows default to the signed-in user
insert into habits (name) values ('Alice stretch');
do $$ begin
  assert (select user_id from habits where name = 'Alice stretch') = 'aaaaaaaa-0000-0000-0000-000000000001',
    'user_id did not default to the signed-in user';
end $$;
rollback;

-- Anonymous caller (the public anon key, not signed in)
begin;
set local role anon;
do $$ begin
  assert (select count(*) from habits) = 0, 'anon can read habits';
  assert (select count(*) from habit_logs) = 0, 'anon can read habit logs';
  assert (select count(*) from journal_entries) = 0, 'anon can read journal entries';
  assert (select count(*) from insights_cache) = 0, 'anon can read the insights cache';
  begin
    insert into journal_entries (user_id, body) values ('aaaaaaaa-0000-0000-0000-000000000001', 'anon write');
    raise exception 'FAIL: anon inserted an entry';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;

-- Deleting Bob's account deletes Bob's data and nothing else
delete from auth.users where id = 'bbbbbbbb-0000-0000-0000-000000000002';
do $$ begin
  assert not exists (select 1 from habits where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'), 'Bob''s habits survived account deletion';
  assert not exists (select 1 from journal_entries where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'), 'Bob''s entries survived account deletion';
  assert not exists (select 1 from habit_logs where habit_id = 'bbbbbbbb-1111-0000-0000-000000000002'), 'Bob''s habit logs survived';
  assert exists (select 1 from journal_entries where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'Alice''s data was deleted too';
end $$;

\echo 'RLS tests passed: users are isolated, anon sees nothing, account deletion cleans up.'
