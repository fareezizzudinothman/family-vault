#!/usr/bin/env bash
# Runs SQL on the database that databases/connection/database.conf names. Always asks first.
#   npm run db:setup              all tables, only in a new, empty database
#   npm run db:apply -- <file>    one SQL file with a change
# On a server without Node.js: bash apps/scripts/apply-sql.sh --new, or with a file.
# Nothing in the application calls this script.
set -euo pipefail
cd "$(dirname "$0")/../.."
source apps/scripts/lib.sh

file="${1:-}"
(($# == 1)) || fail "Usage: npm run db:setup, or npm run db:apply -- <file.sql>"
echo "Database: $DATABASE on $(setting DB_HOST 127.0.0.1):$(setting DB_PORT 5432)"

if [[ "$file" == "--new" ]]; then
  file=apps/scripts/create-tables.sql
  found="$(pg psql -X -At -d "$DATABASE" -c "SELECT 1 FROM pg_namespace WHERE nspname = '$SCHEMA'" < /dev/null)"
  [[ -z "$found" ]] || fail "It already has tables. Nothing was changed."
fi
[[ -f "$file" ]] || fail "Not found: $file"

echo "File:     $file"
read -r -p "Type the name of the database to run it: " answer
[[ "$answer" == "$DATABASE" ]] || fail "Cancelled. Nothing was changed."
pg psql -X -q -v ON_ERROR_STOP=1 -d "$DATABASE" < "$file"
echo "Done."
