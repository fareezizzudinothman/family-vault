#!/usr/bin/env bash
# Creates .env from .env.example with random local secrets. If .env already exists,
# only adds settings it does not have yet; existing values are never changed.
# On the server: bash apps/scripts/setup-env.sh production
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077

example=".env.example"
[[ "${1:-}" == "production" ]] && example=".env.production.example"
[[ -e .env ]] || touch .env
added=()
while IFS= read -r line; do
  [[ "$line" =~ ^([A-Z_]+)= ]] || continue
  name="${BASH_REMATCH[1]}"
  grep -q "^$name=" .env && continue
  case "$line" in
    DB_PASSWORD= | DB_OWNER_PASSWORD=) line+="$(openssl rand -hex 24)" ;;
    APP_ENCRYPTION_KEY=) line+="$(openssl rand -hex 32)" ;;
  esac
  # Make sure the previous line ended before adding a new one.
  [[ -s .env && -n "$(tail -c1 .env)" ]] && echo >> .env
  printf '%s\n' "$line" >> .env
  added+=("$name")
done < "$example"

if ((${#added[@]})); then
  echo "Added to .env: ${added[*]}"
else
  echo ".env already has every setting; nothing changed."
fi
