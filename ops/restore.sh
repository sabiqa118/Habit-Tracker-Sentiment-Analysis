#!/usr/bin/env bash
# Restore an encrypted backup made by ops/backup.sh.
#
#   RESTORE_DATABASE_URL=postgresql://...  BACKUP_PASSPHRASE=...  ops/restore.sh moodhabit-....tar.gpg
#
# Restores into the target database, replacing the MoodHabit tables there. Use a NEW, empty
# database or Supabase project unless you really mean to overwrite. On Supabase, run
# db/supabase/001_auth.sql afterwards to switch Row Level Security back on.
set -euo pipefail

: "${RESTORE_DATABASE_URL:?Set RESTORE_DATABASE_URL to the database to restore INTO}"
: "${BACKUP_PASSPHRASE:?Set BACKUP_PASSPHRASE}"
file=${1:?Usage: ops/restore.sh <backup file>}
PG_RESTORE=${PG_RESTORE:-pg_restore}
PSQL=${PSQL:-psql}

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
gpg --batch --quiet --decrypt --passphrase-fd 3 "$file" 3<<<"$BACKUP_PASSPHRASE" | tar -C "$work" -xf -

if [ -f "$work/auth_users.dump" ]; then
  echo "Restoring auth.users rows..."
  $PG_RESTORE --dbname "$RESTORE_DATABASE_URL" --data-only --no-owner "$work/auth_users.dump" || \
    echo "  (some users already exist; skipped duplicates)"
fi

echo "Restoring public schema..."
$PG_RESTORE --dbname "$RESTORE_DATABASE_URL" --clean --if-exists --no-owner --no-privileges "$work/public.dump"

echo "Expected (from backup):"; cat "$work/counts.txt"
echo "Now in target:"
$PSQL "$RESTORE_DATABASE_URL" -At -F ' ' -c "
  select 'habits', count(*) from public.habits union all
  select 'habit_logs', count(*) from public.habit_logs union all
  select 'journal_entries', count(*) from public.journal_entries"
