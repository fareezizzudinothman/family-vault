---
name: database-patch
description: Create, test, or explain a Family Vault SQL patch and its rollback. Use for any new table, column, index, grant or other database change, and when the owner asks how to apply or undo a patch.
---

# Database patch

Claude Code may apply patches to the local development database (owner decision, 2026-12-23). Never touch production: the owner patches it separately. The app itself never runs patches.

## Create

1. Next number: look in `databases/patches/pending/` and `applied/`. Name: `NNNN_short_name`.
2. Write `pending/NNNN_short_name.sql`, copying the header style of an existing patch: purpose, affects, depends on, rollback. Wrap in `BEGIN`/`COMMIT`, start with `SET LOCAL search_path = family_vault;`, and insert its row in `schema_patches`.
3. Write `rollback/NNNN_short_name.sql`. State in capitals what data it deletes.
4. Every table with family data has `family_id uuid NOT NULL REFERENCES families (id)`. Refer to people with a composite key such as `FOREIGN KEY (x_id, family_id) REFERENCES users (id, family_id)`, so records cannot cross families.
5. Grant `iprfamily_vault` only what the code uses. History tables get no UPDATE or DELETE.
6. If the patch changes existing rows, add a test that starts with old data.
7. Add the name to `databases/connection/required-patches.ts`, a reference copy in `databases/schema/<module>/`, and an entry in `databases/DATABASE_CHANGELOG.md`.

## Test

`npm run test:db`, then `npm test -- integration/database.test.ts`. It applies and rolls back all patches in a temporary database.

## Apply to the local database

Once the tests pass: `npm run db:backup`, then `echo NNNN_short_name | npm run -s db:apply -- NNNN_short_name`. To undo, add `--rollback`; a rollback can delete data, so ask the owner first.

For a new, empty database: `echo pdb | npm run -s db:apply -- --new` applies all of them. The script changes the database that `.env` names, so look at the line `Database:` first.

Files stay in `patches/pending/` until the owner confirms they are applied to production.
