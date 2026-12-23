#!/usr/bin/env bash
# Manually apply ONE patch to the LOCAL development database.
# Usage: npm run db:apply -- 0001_core_foundation [--rollback]
# Nothing in the application calls this script.
set -euo pipefail
cd "$(dirname "$0")/../.."

name="${1:-}"
mode="${2:-}"
if [[ ! "$name" =~ ^[0-9]{4}_[a-z0-9_]+$ ]] || [[ -n "$mode" && "$mode" != "--rollback" ]]; then
  echo "Usage: npm run db:apply -- <patch name without .sql> [--rollback]" >&2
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
[[ -f "$file" ]] || { echo "Not found: $file" >&2; exit 1; }

echo "Database: local Docker service 'postgres' of this project"
echo "File:     $file"
[[ "$mode" == "--rollback" ]] && echo "WARNING:  a rollback can permanently delete data."
read -r -p "Type the patch name to run it: " answer
[[ "$answer" == "$name" ]] || { echo "Cancelled. Nothing was changed."; exit 1; }

docker compose exec -T postgres \
  sh -c 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$file"
echo "Done."
