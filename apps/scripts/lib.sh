# shellcheck shell=bash disable=SC2034 # the values are used by the scripts that load this file
# Shared by the backup and restore scripts. Not started on its own.
# Works for a PostgreSQL container and for a server elsewhere: the tools run in a
# short-lived container, in the network of this computer or in DB_NETWORK.

SETTINGS=databases/connection/database.conf
OWNER_SETTINGS="$SETTINGS"
# On the server, what the app may not know is in a second file.
if [[ -e database/connection/db.env ]]; then
  SETTINGS=database/connection/db.env
  OWNER_SETTINGS=database/connection/owner.env
fi

# setting NAME [DEFAULT]: from the environment, else from the settings files, which are read but never run.
setting() {
  local value="${!1:-}"
  if [[ -z "$value" && -f "$SETTINGS" ]]; then
    value="$(sed -n "s/^$1=//p" "$SETTINGS" "$OWNER_SETTINGS" | tail -n 1)"
    value="${value%$'\r'}"
    if [[ "$value" =~ ^\"(.*)\"$ || "$value" =~ ^\'(.*)\'$ ]]; then value="${BASH_REMATCH[1]}"; fi
  fi
  printf '%s' "${value:-${2:-}}"
}

DATABASE="$(setting DB_NAME pdb)"
SCHEMA="$(setting DB_SCHEMA family_vault)"
APP_USER="$(setting DB_USER iprfamily_vault)"
# Outside the project, so that cleaning up the project never deletes them.
BACKUPS="$(setting BACKUP_DIR "$HOME/family-vault-backups")"

# pg TOOL [ARGUMENTS]: psql, pg_dump and so on, as the owner of the schema.
pg() {
  PGPASSWORD="$(setting POSTGRES_PASSWORD)" \
    PGHOST="$(setting DB_HOST 127.0.0.1)" \
    PGPORT="$(setting DB_PORT 5432)" \
    PGUSER="$(setting POSTGRES_USER family_vault_owner)" \
    docker run --rm -i --network "$(setting DB_NETWORK host)" \
    -e PGPASSWORD -e PGHOST -e PGPORT -e PGUSER postgres:17-alpine "$@"
}

fail() {
  echo "$1" >&2
  exit 1
}

[[ -r "$SETTINGS" || ! -e "$SETTINGS" ]] || fail "Use sudo: the settings are private."
