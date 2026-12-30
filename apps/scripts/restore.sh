#!/usr/bin/env bash
# Restores a full backup NEXT TO the current data. It never overwrites anything.
#   npm run backup:check                                  tests the newest backup
#   npm run backup:check -- <backup folder>               tests this one
#   npm run restore -- <backup folder> <new database> <new folder for the files>
# On a server without Node.js: bash apps/scripts/restore.sh ...
set -euo pipefail
cd "$(dirname "$0")/../.."
source apps/scripts/lib.sh
umask 077

check=""
if [[ "${1:-}" == "--check" ]]; then
  check=yes
  shift
  backup="${1:-$(find "$BACKUPS" -mindepth 1 -maxdepth 1 -type d -name 'family_vault_full_*' ! -name '*.partial' | sort | tail -n 1)}"
  [[ -n "$backup" ]] || fail "There is no full backup in $BACKUPS yet. Make one: npm run backup"
  database="family_vault_check_$(date +%s)_$$"
  files="$(mktemp -d "$BACKUPS/.check-XXXXXX")"
else
  (($# == 3)) || fail "Usage: npm run restore -- <backup folder> <new database> <new folder>"
  backup="$1" database="$2" files="$3"
  [[ "$database" =~ ^[a-z_][a-z0-9_]{0,62}$ ]] || fail "Use a-z, 0-9 and _ for the database name."
fi

created=""
cleanup() {
  [[ -n "$check" ]] || return 0
  # Only what this run has made itself.
  [[ -z "$created" ]] || pg dropdb "$database"
  rm -rf -- "$files"
}
trap cleanup EXIT

[[ -f "$backup/SHA256SUMS" ]] || fail "This is not a full backup: $backup"
echo "Backup: $backup"
(cd "$backup" && sha256sum --quiet --strict -c SHA256SUMS) || fail "The backup is damaged. Use another one."

if [[ -z "$check" && -e "$files" && -n "$(ls -A "$files")" ]]; then
  fail "The folder is not empty: $files. Choose a new one."
fi
if [[ "$(pg psql -X -At -d postgres -c "SELECT 1 FROM pg_database WHERE datname = '$database'")" ]]; then
  # An empty database made by an administrator of the server is fine.
  if [[ "$(pg psql -X -At -d "$database" -c "SELECT 1 FROM pg_namespace WHERE nspname = '$SCHEMA'")" ]]; then
    fail "The database $database already has data. Choose a new name."
  fi
else
  pg createdb "$database"
  created=yes
fi

echo "Restoring the database to $database"
pg pg_restore --exit-on-error --no-owner --single-transaction -d "$database" < "$backup/database.dump"
# Rights on the database itself are not part of a dump.
pg psql -X -q -v ON_ERROR_STOP=1 -v db="$database" -v app="$APP_USER" -d "$database" <<'SQL'
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO :"app";
-- Without remarks about the system tables, which belong to the administrator of the server.
SET client_min_messages = error;
ANALYZE;
SQL

echo "Restoring the files"
mkdir -p "$files"
tar -C "$files" --same-permissions -xf "$backup/files.tar"

echo "Comparing the files with the database"
absolute="$(cd "$files" && pwd)"
# As the user that owns the files, because the container has no special rights.
docker compose run --rm --no-deps -T --user "$(stat -c '%u:%g' "$absolute")" \
  -e DB_NAME="$database" -e STORAGE_ROOT=/data/restored -v "$absolute:/data/restored:ro" \
  app node dist/apps/backend/src/cli/verify.js || fail "The restored data has problems, see above."

if [[ -n "$check" ]]; then
  echo "This backup can be restored. The test copy is removed again."
else
  echo "Restored. The app still uses the old data. To switch, stop the app and then:"
  echo "  In $SETTINGS set DB_NAME=$database"
  echo "  Files, on the server: set STORAGE_ROOT=$absolute"
  echo "  Files, on a computer for development: rename storage/, then rename $absolute to storage"
fi
