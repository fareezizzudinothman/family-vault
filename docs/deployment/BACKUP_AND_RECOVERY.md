# Backup and recovery

On the server use the `bash databases/scripts/...` commands. On the development computer `npm run backup`, `npm run backup:check` and `npm run restore -- ...` do the same.

## What is in a backup

A folder `family_vault_full_<date>_<time>` with the database, all files, a short description and checksums.

**Not included: `.env`.** Keep it in a password manager. Without `APP_ENCRYPTION_KEY`, everyone with two-step login must set it up again. Nothing else is lost.

Backups are not encrypted and contain everything about the family. The folders are readable only by the user who made them. Encrypt a copy before it leaves the house:

```bash
tar -C /opt/family-vault/backups -cf - family_vault_full_<date>_<time> | gpg --symmetric --cipher-algo AES256 -o vault.tar.gpg
```

## Every night

`crontab -e`, as the user that owns the storage folder:

```cron
30 2 * * * cd /opt/family-vault/app && bash databases/scripts/backup.sh --keep 14 >> /opt/family-vault/backups/backup.log 2>&1
0 4 1 * *  cd /opt/family-vault/app && bash databases/scripts/restore.sh --check >> /opt/family-vault/backups/backup.log 2>&1
```

- The first line keeps the newest 14 backups and deletes older ones, only after a new one succeeded. Each backup is a complete copy, so check that the disk has room for 15.
- The second line tests once a month whether the newest backup can really be restored. It uses a temporary database and folder and removes them again.
- Nothing tells you when a backup fails. Look at the log once a month: the last lines must say `This backup can be restored`.
- The app keeps running during a backup. 1.2 GB took 9 seconds on the development computer.

Copy backups to a second place regularly, such as a USB disk that is not always connected. A backup on the same disk does not survive a broken disk, theft or ransomware.

## Restore

It never overwrites anything. The data goes to a new database and a new folder, next to the current ones:

```bash
bash databases/scripts/restore.sh /opt/family-vault/backups/family_vault_full_<date>_<time> pdb_restored /opt/family-vault/storage-restored
```

It checks the checksums, restores, and compares every file with its record. Then switch:

1. Set `DB_NAME` and `STORAGE_ROOT` in `.env` to the new ones.
2. `docker compose up -d --wait app`
3. Look around in the app. To go back, set the old values and repeat step 2.
4. Delete the old database and folder only after some days, by hand.

What was added after the backup exists only in the old database and folder.

## When something happens

- **Someone deleted something.** Documents, photos and notes are in the trash of their page. Records without a trash are only in a backup: restore it to a new place and look there.
- **The app does not start.** `docker compose ps`, then `docker compose logs --tail 50 app`. `/api/health/ready` says whether the database or the storage is the problem.
- **"Bind source path does not exist".** The disk with the storage folder is not connected. Connect it and start again. Do not make an empty folder instead.
- **A new version is broken.** Go back as described in [Moving to the server](../DEPLOYMENT.md).
- **Files are missing or damaged.** `docker compose exec app node dist/apps/backend/src/cli/verify.js` names them. Restore a backup to a new place and copy only those files back to the same names.
- **The server is gone.** Take data to a new server, below.
- **Someone may have got in.** Stop the app with `docker compose stop app`. Make a backup for later study. Change `DB_PASSWORD` and `DB_OWNER_PASSWORD`, both in PostgreSQL with `\password` and in `.env`. Set new passwords for all accounts, which also logs them out everywhere. If the server itself was entered, install it again and restore a backup from before.
- **`.env` is lost.** Make a new one, set the passwords again in PostgreSQL with `\password`, and set up two-step login again: `docker compose run --rm app node dist/apps/backend/src/cli/user.js recover --disable-mfa`.

## Take data to a new server

1. Follow "First installation" in [Moving to the server](../DEPLOYMENT.md) up to the empty database. Do not apply patches.
2. Put your saved `.env` in place if you have it, so two-step login keeps working. From the development computer, copy only the value of `APP_ENCRYPTION_KEY`.
3. `docker compose build app`
4. `bash databases/scripts/restore.sh <backup folder> pdb /opt/family-vault/storage`. This works because both are still empty.
5. Continue with step 4 of the first installation, without making a login.
6. Compare: the same people, number of documents and newest photos.

How much can be lost: at most what was added since the last nightly backup.
