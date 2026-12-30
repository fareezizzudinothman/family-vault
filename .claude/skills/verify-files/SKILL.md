---
name: verify-files
description: Compare all stored files of Family Vault with their database records. Use when a file is missing or damaged, after a restore or moving the storage folder, or when a module gets a new column for files.
---

# Verify files

`npm run verify`, or on the server `docker compose exec app node dist/apps/backend/src/cli/verify.js`. It only reads.

- PROBLEM, exit code 1: missing patches, missing files, wrong size or checksum, records that point to another family.
- Note, exit code 0: files without a record, and unfinished uploads. Never delete them without asking the owner.

Code: `apps/backend/src/modules/integrity/integrity.service.ts`, used by `apps/backend/src/cli/verify.ts`.

A new column that names a file must be added to `FILES` there. `integrity.test.ts` fails when a column ending in `_key` is not in its list, so keep that ending. Links between family tables that do not compare `family_id` are found by themselves.
