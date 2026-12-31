#!/usr/bin/env bash
# Only for the server, with its shared PostgreSQL. Started once by the owner, never by the app or
# a deployment. In the folder deployment: sudo bash database/scripts/create-database.sh
# Creates the login of the app, with the password from db.env, and the database if it does not
# exist yet. Other projects in the same database are not touched. Creates no tables.
set -euo pipefail
scripts="$(cd "$(dirname "$0")" && pwd)"
cd "$scripts/../.."
# shellcheck source=apps/scripts/lib.sh
source "$scripts/lib.sh"

[[ -n "$server" ]] || fail "This is only for the server. On this computer: npm run db:up"
[[ -n "$(setting DB_PASSWORD)" ]] || fail "DB_PASSWORD is empty in $SETTINGS"
if [[ -n "$(pg psql -X -At -c "SELECT 1 FROM pg_roles WHERE rolname = '$APP_USER'" < /dev/null)" ]]; then
  echo "The login $APP_USER exists. Its password will be changed to the one in $SETTINGS."
else
  echo "Creates the login $APP_USER."
fi
echo "Creates the database $DATABASE if it does not exist."
read -r -p "Type the name of the database to continue: " answer
[[ "$answer" == "$DATABASE" ]] || fail "Cancelled. Nothing was changed."

# As text for psql, and not as an argument that others on the server could see.
variable() { printf "\\\\set %s '%s'\n" "$1" "$(sed "s/\\\\/\\\\\\\\/g; s/'/''/g" <<< "$2")"; }
{
  variable app "$APP_USER"
  variable password "$(setting DB_PASSWORD)"
  variable db "$DATABASE"
  cat <<'SQL'
SELECT format('CREATE ROLE %I', :'app')
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app') \gexec
ALTER ROLE :"app" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'password';
SELECT format('CREATE DATABASE %I', :'db')
  WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db') \gexec
GRANT CONNECT ON DATABASE :"db" TO :"app";
SQL
} | pg psql -X -q -v ON_ERROR_STOP=1 -d postgres
echo "Done. Next, for a new installation: sudo bash database/scripts/apply-sql.sh --new"
