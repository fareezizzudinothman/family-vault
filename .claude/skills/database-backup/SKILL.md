---
name: database-backup
description: Back up or restore the local Family Vault database. Use before patches or rollbacks, or when the owner asks about backups or recovering data.
---

# Database backup

- Create: `npm run db:backup`. The dump goes to `databases/backups/`, which Git ignores. The script checks that the dump can be read.
- It covers the database only. `storage/` needs a separate copy, and so does `APP_ENCRYPTION_KEY` from `.env`.
- Restore into a **new** database first, using the commands in `databases/DATABASE.md`. Never overwrite the current one without the owner's approval.
