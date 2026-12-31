---
name: database-backup
description: Back up, test or restore Family Vault, the database alone or with all files. Use before database changes, when a backup or restore fails, or when the owner asks about backups or recovering data.
---

# Backup and restore

- `npm run db:backup`: only the database, before changing tables.
- `npm run backup [-- --keep N]`: database and files in `~/family-vault-backups/family_vault_full_<date>_<time>/`. `--keep` deletes older full backups; never add it without the owner's wish.
- `npm run backup:check [-- <folder>]`: restores to a temporary database and folder, compares, removes both.
- `npm run restore -- <folder> <new database> <new folder>`: next to the current data. It prints how to switch; ask the owner first.

On the server: `sudo bash apps/scripts/backup.sh` and `restore.sh`, with the same options, in the folder `deployment`. Only the schema `family_vault` is saved, because other projects can share the database.

Code: `apps/scripts/{lib,backup,restore}.sh`. PostgreSQL tools run in a short-lived container with the network of the computer, so they work with any database that the settings file names (on the server `db.env` and `owner.env`). The comparison runs in the image of the app: build it first.

- Backups are outside the project on purpose. `BACKUP_DIR` in the settings file changes the folder.
- They are not encrypted, and the settings file is not in them. Its `APP_ENCRYPTION_KEY` must be kept separately.
- `pg` in `lib.sh` reads standard input. Add `< /dev/null` when the script itself still has to read an answer.
- The database is saved before the files, so a file added in between is extra and not missing.

Every night on the server, with `sudo crontab -e`, and once a month a test:

```cron
30 2 * * * cd /opt/webstack/projects/family-vault/deployment && bash apps/scripts/backup.sh --keep 14 >> /opt/webstack/projects/family-vault/backups/backup.log 2>&1
0 4 1 * *  cd /opt/webstack/projects/family-vault/deployment && bash apps/scripts/restore.sh --check >> /opt/webstack/projects/family-vault/backups/backup.log 2>&1
```
