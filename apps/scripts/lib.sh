# shellcheck shell=bash disable=SC2034 # the values are used by the scripts that load this file
# Shared by the backup and restore scripts. Not started on its own.
# The PostgreSQL tools run in a container, so nothing has to be installed.

SETTINGS=databases/connection/database.conf
# The folder of a project on the server: deployment/database/connection/db.env
server=""
if [[ -e database/connection/db.env ]]; then
  server=yes
  SETTINGS=database/connection/db.env
fi

# setting NAME [DEFAULT]: from the environment, else from the settings file, which is read but never run.
setting() {
  local value="${!1:-}"
  if [[ -z "$value" && -f "$SETTINGS" ]]; then
    value="$(sed -n "s/^$1=//p" "$SETTINGS" | tail -n 1)"
    value="${value%$'\r'}"
    if [[ "$value" =~ ^\"(.*)\"$ || "$value" =~ ^\'(.*)\'$ ]]; then value="${BASH_REMATCH[1]}"; fi
  fi
  printf '%s' "${value:-${2:-}}"
}

DATABASE="$(setting DB_NAME pdb)"
SCHEMA="$(setting DB_SCHEMA family_vault)"
APP_USER="$(setting DB_USER iprfamily_vault)"
# Outside the project, so that cleaning up the project never deletes them.
if [[ -n "$server" ]]; then
  BACKUPS="$(setting BACKUP_DIR "$(cd .. && pwd)/backups")"
  FILES=../storage
else
  BACKUPS="$(setting BACKUP_DIR "$HOME/family-vault-backups")"
  FILES="$(setting STORAGE_ROOT ./storage)"
fi

# pg TOOL [ARGUMENTS]: psql, pg_dump and so on, as the owner of the schema.
pg() {
  if [[ -n "$server" ]]; then
    # Inside the shared PostgreSQL container, as its administrator. That needs no password.
    docker exec -i -e PGUSER=postgres "$(setting DB_HOST postgres-db)" "$@"
    return
  fi
  PGPASSWORD="$(setting POSTGRES_PASSWORD)" \
    PGHOST="$(setting DB_HOST 127.0.0.1)" \
    PGPORT="$(setting DB_PORT 5432)" \
    PGUSER="$(setting POSTGRES_USER family_vault_owner)" \
    docker run --rm -i --network host \
    -e PGPASSWORD -e PGHOST -e PGPORT -e PGUSER postgres:17-alpine "$@"
}

fail() {
  echo "$1" >&2
  exit 1
}

[[ -r "$SETTINGS" || ! -e "$SETTINGS" ]] || fail "Use sudo: the settings are private."
