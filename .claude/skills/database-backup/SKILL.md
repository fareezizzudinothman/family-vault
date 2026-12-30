---
name: database-backup
description: Back up, test or restore Family Vault, the database alone or with all files. Use before patches or rollbacks, when a backup or restore fails, or when the owner asks about backups or recovering data.
---

# Backup and restore

- `npm run db:backup`: only the database, before a patch.
- `npm run backup [-- --keep N]`: database and files in `databases/backups/family_vault_full_<date>_<time>/`. `--keep` deletes older full backups; never add it without the owner's wish.
- `npm run backup:check [-- <folder>]`: restores to a temporary database and folder, compares, removes both.
- `npm run restore -- <folder> <new database> <new folder>`: next to the current data. Switching means changing `DB_NAME` and `STORAGE_ROOT` in `.env`; ask the owner first.

Code: `databases/scripts/{lib,backup,restore}.sh`. PostgreSQL tools run in a short-lived container with the network of the computer, so they work with any database that `.env` names. The comparison runs in the image of the app: build it first.

- `pg` in `lib.sh` reads standard input. Add `< /dev/null` when the script itself still has to read an answer.
- The database is saved before the files, so a file added in between is extra and not missing.
- `.env` is not in a backup; `APP_ENCRYPTION_KEY` must be kept separately.
- Do not run these while browser tests run: they start containers.

For the server and recovery: `docs/deployment/BACKUP_AND_RECOVERY.md`.
