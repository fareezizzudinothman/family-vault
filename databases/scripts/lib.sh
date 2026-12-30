# Shared by the backup and restore scripts. Not started on its own.
# Works for a PostgreSQL container and for a server elsewhere: the tools run in a
# short-lived container that uses the network of this computer.

# setting NAME [DEFAULT]: from the environment, else from .env, which is read but never run.
setting() {
  local value="${!1:-}"
  if [[ -z "$value" && -f .env ]]; then
    value="$(sed -n "s/^$1=//p" .env | tail -n 1)"
    value="${value%$'\r'}"
    if [[ "$value" =~ ^\"(.*)\"$ || "$value" =~ ^\'(.*)\'$ ]]; then value="${BASH_REMATCH[1]}"; fi
  fi
  printf '%s' "${value:-${2:-}}"
}

DATABASE="$(setting DB_NAME pdb)"
SCHEMA="$(setting DB_SCHEMA family_vault)"
APP_USER="$(setting DB_USER iprfamily_vault)"
BACKUPS="$(setting BACKUP_DIR databases/backups)"

# pg TOOL [ARGUMENTS]: psql, pg_dump and so on, as the owner of the schema.
pg() {
  PGPASSWORD="$(setting DB_OWNER_PASSWORD)" \
    PGHOST="$(setting DB_HOST 127.0.0.1)" \
    PGPORT="$(setting DB_PORT 5432)" \
    PGUSER="$(setting DB_OWNER_USER family_vault_owner)" \
    docker run --rm -i --network host \
    -e PGPASSWORD -e PGHOST -e PGPORT -e PGUSER postgres:17-alpine "$@"
}

fail() {
  echo "$1" >&2
  exit 1
}
