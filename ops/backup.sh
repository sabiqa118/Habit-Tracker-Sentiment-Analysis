#!/usr/bin/env bash
# Encrypted database backup.
#
#   BACKUP_DATABASE_URL=postgresql://...  BACKUP_PASSPHRASE=...  ops/backup.sh [output-dir]
#
# Writes ONE file, moodhabit-<UTC timestamp>.tar.gpg, encrypted with AES-256 (gpg symmetric).
# Nothing unencrypted is left behind. Restore with ops/restore.sh.
#
# Contents: the public schema (tables + data) and, on Supabase, the auth.users rows, so entries
# can be matched to accounts again after a restore.
# On Supabase, use the SESSION pooler (port 5432 on the pooler host) with ?sslmode=require:
# pg_dump doesn't work through the transaction pooler (port 6543).
set -euo pipefail

: "${BACKUP_DATABASE_URL:?Set BACKUP_DATABASE_URL (GitHub: Settings > Secrets and variables > Actions)}"
: "${BACKUP_PASSPHRASE:?Set BACKUP_PASSPHRASE (a long random passphrase, also stored in your password manager)}"
PG_DUMP=${PG_DUMP:-pg_dump}
PSQL=${PSQL:-psql}
OUT_DIR=${1:-backups}

stamp=$(date -u +%Y-%m-%dT%H%MZ)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$OUT_DIR"

echo "Dumping public schema..."
$PG_DUMP "$BACKUP_DATABASE_URL" --schema=public --no-owner --no-privileges --format=custom --file "$work/public.dump"

if [ "$($PSQL "$BACKUP_DATABASE_URL" -Atc "select to_regclass('auth.users') is not null")" = "t" ]; then
  echo "Dumping auth.users rows..."
  $PG_DUMP "$BACKUP_DATABASE_URL" --data-only --table=auth.users --format=custom --file "$work/auth_users.dump"
fi

# Row counts only (no content), to check a restore is complete
$PSQL "$BACKUP_DATABASE_URL" -At -F ' ' -c "
  select 'habits', count(*) from public.habits union all
  select 'habit_logs', count(*) from public.habit_logs union all
  select 'journal_entries', count(*) from public.journal_entries" > "$work/counts.txt"
echo "created_utc $stamp" >> "$work/counts.txt"

file="$OUT_DIR/moodhabit-$stamp.tar.gpg"
tar -C "$work" -cf - . | gpg --batch --yes --quiet --symmetric --cipher-algo AES256 \
  --passphrase-fd 3 --output "$file" 3<<<"$BACKUP_PASSPHRASE"

echo "Backup written: $file ($(du -h "$file" | cut -f1))"
cat "$work/counts.txt"
