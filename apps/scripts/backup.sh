#!/usr/bin/env bash
# Saves the database and all stored files, or only the database.
#   npm run backup                    database and files, for keeping
#   npm run backup -- --keep 14       also deletes full backups older than the newest 14
#   npm run db:backup                 database only, quick, before changing tables
# On the server, in the folder deployment: sudo bash database/scripts/backup.sh [--database-only] [--keep N]
set -euo pipefail
scripts="$(cd "$(dirname "$0")" && pwd)"
cd "$scripts/../.."
# shellcheck source=apps/scripts/lib.sh
source "$scripts/lib.sh"
umask 077

keep=""
only_database=""
while (($#)); do
  case "$1" in
    --database-only) only_database=yes ;;
    --keep)
      keep="${2:-}"
      [[ "$keep" =~ ^[1-9][0-9]*$ ]] || fail "--keep needs a number of at least 1"
      shift
      ;;
    *) fail "Unknown option: $1" ;;
  esac
  shift
done
# Only the normal folder is made. A missing other one can be a disk that is not connected.
[[ -n "$(setting BACKUP_DIR)" ]] || mkdir -p "$BACKUPS"
[[ -d "$BACKUPS" ]] || fail "The backup folder does not exist: $BACKUPS"

# Reading the table of contents proves the dump is complete enough to open.
dump() {
  # Only the schema of Family Vault: other projects can be in the same database.
  pg pg_dump -Fc -n "$SCHEMA" -d "$DATABASE" > "$1"
  pg pg_restore --list < "$1" > /dev/null
}

name="family_vault_$(date +%Y%m%d_%H%M%S)"
if [[ -n "$only_database" ]]; then
  file="$BACKUPS/$name.dump"
  trap 'rm -f "$file.partial"' EXIT
  dump "$file.partial"
  mv "$file.partial" "$file"
  echo "Backup of the database saved: $file"
  exit 0
fi

files="$FILES"
[[ -d "$files" ]] || fail "The folder with the files does not exist: $files"
needed="$(du -sk "$files" | cut -f1)"
free="$(df -Pk "$BACKUPS" | awk 'NR == 2 { print $4 }')"
((free > needed + needed / 10 + 51200)) || fail "Not enough free space in $BACKUPS"

target="$BACKUPS/${name/family_vault_/family_vault_full_}"
partial="$target.partial"
trap 'rm -rf "$partial"' EXIT
mkdir "$partial"

# The database first: a file added afterwards is then only extra, never missing.
dump "$partial/database.dump"
# Status 1 means that something changed while reading, such as an upload. The rest is complete.
tar -C "$files" --exclude=./temp/* -cf "$partial/files.tar" . || (($? == 1))
{
  echo "Family Vault $(sed -n 's/^  "version": "\(.*\)",$/\1/p' package.json 2> /dev/null)"
  echo "Made: $(date '+%Y-%m-%d %H:%M:%S %Z')"
  echo "Database: $DATABASE"
  echo "Not included: $SETTINGS. APP_ENCRYPTION_KEY from it is needed for two-step login."
} > "$partial/about.txt"
(cd "$partial" && sha256sum database.dump files.tar about.txt > SHA256SUMS)
mv "$partial" "$target"
echo "Backup saved: $target ($(du -sh "$target" | cut -f1))"

if [[ -n "$keep" ]]; then
  # Names contain the date, so sorting by name sorts by age. Only complete, full backups count.
  find "$BACKUPS" -mindepth 1 -maxdepth 1 -type d \
    -regextype posix-extended -regex '.*/family_vault_full_[0-9]{8}_[0-9]{6}' \
    | sort -r | tail -n "+$((keep + 1))" | while IFS= read -r old; do
    rm -rf -- "$old"
    echo "Old backup deleted: $old"
  done
fi
