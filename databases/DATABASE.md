# Database

PostgreSQL 17, accessed with `pg` and parameterized SQL. No ORM and no automatic migrations.

## Names

- Database `pdb`, schema `family_vault`. Nothing is stored in the `public` schema.
- The app sets `search_path` to `DB_SCHEMA` on each connection, so queries do not name the schema. Each patch sets it with `SET LOCAL search_path`.

## Accounts

- `family_vault_owner` owns the schema. Used by Docker, the patch script and the tests. The app does not use it.
- `iprfamily_vault` is the application login. It cannot create, alter or drop tables. Each patch grants it only the row access it needs.

Patches refer to `iprfamily_vault` by name, so keep `DB_USER` at that value.

## First-time setup

1. `npm run setup:env`
2. `npm run db:up`. On an empty volume, `databases/scripts/init/01-app-role.sh` creates the app login. It creates no tables.
3. `npm run db:apply -- --new` applies all patches to the empty database, after you type its name.

Passwords are set when the volume is first created. Changing them in `.env` later does not change them in PostgreSQL.

## Applying a patch (always manual)

```bash
npm run db:backup
npm run db:apply -- 0001_core_foundation
```

The script uses the database in `.env`, shows its address and the file, and asks you to type the name of the patch. Each patch is one transaction, so a failure changes nothing. Applying the same patch twice fails safely.

To undo it: `npm run db:apply -- 0001_core_foundation --rollback`. A rollback can delete data.

See what has been applied:

```bash
docker compose exec postgres psql -U family_vault_owner -d pdb -c 'SELECT * FROM family_vault.schema_patches'
```

During development, Claude Code applies patches to the local database. Production is patched separately and by hand. A file moves from `patches/pending/` to `patches/applied/` after the owner confirms it is applied to production.

## Writing a patch

- Name: `NNNN_short_name.sql`, with a file of the same name in `patches/rollback/`.
- Header: purpose, affected tables, dependencies.
- Wrap in `BEGIN`/`COMMIT`, and insert its own row into `schema_patches`.
- Grant `iprfamily_vault` the minimum access.
- Update the reference copy in `schema/<module>/` and `DATABASE_CHANGELOG.md`.
- `npm run test:integration` applies and rolls back every patch in a temporary database.
- Add its name to `connection/required-patches.ts`, so the app reports when it is missing.

## Backup and restore

- `npm run db:backup`: only the database, as a file in `backups/`. Quick, for use before a patch.
- `npm run backup`: the database and all files. `npm run backup:check` restores the newest one to a temporary place, compares it and removes it again.
- `npm run restore -- <backup folder> <new database> <new folder>`: restores next to the current data, never over it.

Everything about backups, also for the server: `docs/deployment/BACKUP_AND_RECOVERY.md`. Git ignores `backups/`.

A file made with `npm run db:backup` is restored by hand, into a new database:

```bash
docker compose exec postgres createdb -U family_vault_owner pdb_restored
docker compose exec -T postgres pg_restore --exit-on-error -U family_vault_owner -d pdb_restored < databases/backups/<file>.dump
docker compose exec postgres psql -U family_vault_owner -d pdb_restored -c 'REVOKE ALL ON DATABASE pdb_restored FROM PUBLIC; GRANT CONNECT ON DATABASE pdb_restored TO iprfamily_vault'
```
