#!/usr/bin/env bash
# Creates the private settings file databases/connection/database.conf with random passwords.
# If it already exists, only adds settings it does not have yet; values are never changed.
#   npm run setup
# On the server: bash apps/scripts/setup.sh production
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077

settings="databases/connection/database.conf"
example="apps/scripts/settings.example"
[[ "${1:-}" == "production" ]] && example="apps/scripts/settings.server.example"
[[ -e "$settings" ]] || touch "$settings"
added=()
while IFS= read -r line; do
  [[ "$line" =~ ^([A-Z_]+)= ]] || continue
  name="${BASH_REMATCH[1]}"
  grep -q "^$name=" "$settings" && continue
  case "$line" in
    DB_PASSWORD= | POSTGRES_PASSWORD=) line+="$(openssl rand -hex 24)" ;;
    APP_ENCRYPTION_KEY=) line+="$(openssl rand -hex 32)" ;;
  esac
  # Make sure the previous line ended before adding a new one.
  [[ -s "$settings" && -n "$(tail -c1 "$settings")" ]] && echo >> "$settings"
  printf '%s\n' "$line" >> "$settings"
  added+=("$name")
done < "$example"

if ((${#added[@]})); then
  echo "Added to $settings: ${added[*]}"
else
  echo "$settings already has every setting; nothing changed."
fi
