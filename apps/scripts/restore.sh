#!/usr/bin/env bash
# Restores a full backup NEXT TO the current data. It never overwrites anything.
#   npm run backup:check                                  tests the newest backup
#   npm run backup:check -- <backup folder>               tests this one
#   npm run restore -- <backup folder> <new database> <new folder for the files>
# On the server, in the folder deployment: sudo bash database/scripts/restore.sh ...
set -euo pipefail
scripts="$(cd "$(dirname "$0")" && pwd)"
cd "$scripts/../.."
# shellcheck source=apps/scripts/lib.sh
source "$scripts/lib.sh"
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
pg psql -X -q -c "SET client_min_messages = error" -c "ANALYZE" -d "$database"
# Rights on the database itself are not part of a dump. A database that was there already can
# belong to other projects too, so its rights stay as they are.
if [[ -n "$created" ]]; then
  pg psql -X -q -v ON_ERROR_STOP=1 -v db="$database" -v app="$APP_USER" -d "$database" <<'SQL'
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO :"app";
SQL
fi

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
  echo "  Files: rename $(cd "$FILES" && pwd), then give $absolute that name"
fi
