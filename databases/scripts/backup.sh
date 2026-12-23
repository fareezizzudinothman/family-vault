#!/usr/bin/env bash
# Saves a dump of the LOCAL development database to databases/backups (gitignored).
# It covers the database only; copy the storage folder separately.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077

file="databases/backups/family_vault_$(date +%Y%m%d_%H%M%S).dump"
trap 'rm -f "$file.partial"' EXIT
docker compose exec -T postgres \
  sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$file.partial"
# Reading the table of contents proves the dump is complete enough to open.
docker compose exec -T postgres pg_restore --list < "$file.partial" > /dev/null
mv "$file.partial" "$file"
echo "Backup saved: $file"
