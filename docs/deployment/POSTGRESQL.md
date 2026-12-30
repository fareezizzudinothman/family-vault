# PostgreSQL on the server

PostgreSQL 17 is needed. There are two accounts:

- `family_vault_owner` owns the tables. Only for patches and backups. The app never gets its password.
- `iprfamily_vault` is the app. It can read and write rows but not change tables. Keep this name: the patches use it.

Both passwords are in `.env`, made by the setup script.

## A new PostgreSQL for the app

With `COMPOSE_PROFILES=database` in `.env`:

```bash
docker compose up -d --wait postgres
```

It creates both accounts and the empty database, and answers only on `127.0.0.1`. If port 5432 is already used on the server, change `DB_PORT` first. The passwords are set at this first start; changing them in `.env` later does not change them in PostgreSQL.

## The PostgreSQL that is already there

Leave `COMPOSE_PROFILES=` empty, and set `DB_HOST` and `DB_PORT` in `.env`. Then connect with `psql` as an administrator and run this once. It adds new things only; other databases are not touched.

```sql
CREATE ROLE family_vault_owner LOGIN CREATEDB;
\password family_vault_owner
CREATE ROLE iprfamily_vault LOGIN;
\password iprfamily_vault
CREATE DATABASE pdb OWNER family_vault_owner;
REVOKE ALL ON DATABASE pdb FROM PUBLIC;
GRANT CONNECT ON DATABASE pdb TO iprfamily_vault;
```

`\password` asks for the password without writing it to a log. Use `DB_OWNER_PASSWORD` and `DB_PASSWORD` from `.env`.

`CREATEDB` lets the backup test make a temporary database. The owner needs no other rights, and is not a superuser.

If PostgreSQL is on another computer:

- Allow only the address of the app server in `pg_hba.conf`, with `hostssl` and `scram-sha-256`.
- Set `DB_SSL=true`. The certificate must be from a known authority. The app has no setting for a certificate made by yourself, and it refuses unknown ones. **Not rehearsed**
- The scripts for patches and backups do not ask for encryption by themselves. Run them only inside a network you trust.

## Patches

Always by hand, never by the app:

```bash
bash databases/scripts/apply-patch.sh --new                 # a new, empty database: all of them
bash databases/scripts/apply-patch.sh 0016_example          # later: one at a time, after a backup
```

The script shows which database it will change and asks you to type a name. Each patch is one transaction: if it fails, nothing changed.

See what is applied:

```sql
SELECT * FROM family_vault.schema_patches ORDER BY patch_name;
```

## Care

PostgreSQL cleans up by itself. A new major version, such as 18, needs a move with a backup and restore: a data folder of version 17 does not start with 18.
