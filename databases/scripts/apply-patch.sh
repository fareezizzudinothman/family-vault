#!/usr/bin/env bash
# Manually apply ONE patch to the database that .env names.
#   npm run db:apply -- 0001_core_foundation [--rollback]
# A new, empty database can get all of them at once:
#   npm run db:apply -- --new
# On a server without Node.js: bash databases/scripts/apply-patch.sh ...
# Nothing in the application calls this script.
set -euo pipefail
cd "$(dirname "$0")/../.."
source databases/scripts/lib.sh

name="${1:-}"
mode="${2:-}"
where="$DATABASE on $(setting DB_HOST 127.0.0.1):$(setting DB_PORT 5432)"
run() { pg psql -X -q -v ON_ERROR_STOP=1 -d "$DATABASE"; }

if [[ "$name" == "--new" && -z "$mode" ]]; then
  found="$(pg psql -X -At -d "$DATABASE" -c "SELECT 1 FROM pg_namespace WHERE nspname = '$SCHEMA'" < /dev/null)"
  [[ -z "$found" ]] || fail "$where already has tables. Apply new patches one at a time."
  mapfile -t patches < <(find databases/patches/pending databases/patches/applied -name '*.sql' -printf '%f %p\n' | sort | cut -d' ' -f2)
  echo "Database: $where (empty)"
  echo "Patches:  ${#patches[@]}"
  read -r -p "Type the name of the database to apply all of them: " answer
  [[ "$answer" == "$DATABASE" ]] || fail "Cancelled. Nothing was changed."
  for file in "${patches[@]}"; do
    run < "$file" || fail "Stopped at $file. The ones before it are applied."
    echo "Applied: $(basename "$file" .sql)"
  done
  exit 0
fi

if [[ ! "$name" =~ ^[0-9]{4}_[a-z0-9_]+$ ]] || [[ -n "$mode" && "$mode" != "--rollback" ]]; then
  echo "Usage: npm run db:apply -- <patch name without .sql> [--rollback]" >&2
  echo "       npm run db:apply -- --new" >&2
  echo "Pending patches:" >&2
  ls databases/patches/pending >&2
  exit 2
fi

if [[ "$mode" == "--rollback" ]]; then
  file="databases/patches/rollback/$name.sql"
else
  file="databases/patches/pending/$name.sql"
  [[ -f "$file" ]] || file="databases/patches/applied/$name.sql"
fi
[[ -f "$file" ]] || fail "Not found: $file"

echo "Database: $where"
echo "File:     $file"
[[ "$mode" == "--rollback" ]] && echo "WARNING:  a rollback can permanently delete data."
read -r -p "Type the patch name to run it: " answer
[[ "$answer" == "$name" ]] || fail "Cancelled. Nothing was changed."

run < "$file"
echo "Done."
