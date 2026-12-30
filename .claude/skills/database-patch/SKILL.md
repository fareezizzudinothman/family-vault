---
name: database-patch
description: Change the tables of the Family Vault database, or set up a new one. Use for any new table, column, index, grant or other database change, and when the owner asks how to apply one.
---

# Database change

All tables are in `apps/scripts/create-tables.sql`, for a new, empty database: `npm run db:setup`. An existing database is changed with one SQL file per change. The app itself never runs SQL files that change tables. Claude Code may change the local database; never touch production, the owner does that.

1. Name: `NNNN_short_name`, the number after the last one in `databases/connection/required-patches.ts`.
2. Write `apps/scripts/NNNN_short_name.sql` with purpose and affected tables at the top. Wrap in `BEGIN`/`COMMIT`, start with `SET LOCAL search_path = family_vault;`, and insert its row in `schema_patches`, like the parts of `create-tables.sql`.
3. Every table with family data has `family_id uuid NOT NULL REFERENCES families (id)`. Refer to people with a composite key such as `FOREIGN KEY (x_id, family_id) REFERENCES users (id, family_id)`, so records cannot cross families.
4. Grant `iprfamily_vault` only what the code uses. History tables get no UPDATE or DELETE.
5. Add the name to `required-patches.ts` and the same SQL at the end of `create-tables.sql`.
6. Try it in a temporary PostgreSQL container first, both ways: the old tables plus the change, and the whole `create-tables.sql`. `pg_dump --schema-only` of both must be the same. `DB_PORT=<port>` before a command chooses the other database.
7. `npm run db:backup`, then `npm run db:apply -- apps/scripts/NNNN_short_name.sql`. Look at the line `Database:` first.

Tell the owner in plain words when a change deletes data, and ask before. Keep the file until it is applied on the server; afterwards it can be removed.
