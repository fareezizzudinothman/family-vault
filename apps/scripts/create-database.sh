#!/usr/bin/env bash
# Only for a server with a shared PostgreSQL. Started once by the owner, never by the app or a
# deployment: sudo bash apps/scripts/create-database.sh
# Creates the two logins, with the passwords from the settings files, and the database if it
# does not exist yet. Other projects in the same database are not touched. Creates no tables.
set -euo pipefail
cd "$(dirname "$0")/../.."
source apps/scripts/lib.sh

container="$(setting DB_CONTAINER postgres-db)"
owner="$(setting POSTGRES_USER family_vault_owner)"
[[ -n "$(setting POSTGRES_PASSWORD)" && -n "$(setting DB_PASSWORD)" ]] || fail "The settings files are missing."

echo "PostgreSQL container: $container"
echo "Creates the logins $owner and $APP_USER, or sets their passwords again if they exist."
echo "Creates the database $DATABASE if it does not exist."
read -r -p "Type the name of the database to continue: " answer
[[ "$answer" == "$DATABASE" ]] || fail "Cancelled. Nothing was changed."

# As text for psql, and not as an argument that others on the server could see.
variable() { printf "\\\\set %s '%s'\n" "$1" "$(sed "s/\\\\/\\\\\\\\/g; s/'/''/g" <<< "$2")"; }
{
  variable owner "$owner"
  variable owner_password "$(setting POSTGRES_PASSWORD)"
  variable app "$APP_USER"
  variable app_password "$(setting DB_PASSWORD)"
  variable db "$DATABASE"
  cat <<'SQL'
SELECT format('CREATE ROLE %I', name) FROM unnest(ARRAY[:'owner', :'app']) AS name
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = name) \gexec
-- CREATEDB: to test a backup in a temporary database.
ALTER ROLE :"owner" LOGIN NOSUPERUSER CREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'owner_password';
ALTER ROLE :"app" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'app_password';
SELECT format('CREATE DATABASE %I', :'db')
  WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db') \gexec
-- CREATE: to make the schema of Family Vault.
GRANT CONNECT, CREATE ON DATABASE :"db" TO :"owner";
GRANT CONNECT ON DATABASE :"db" TO :"app";
SQL
} | docker exec -i "$container" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres
echo "Done. Next, for a new installation: sudo bash apps/scripts/apply-sql.sh --new"
