---
name: move-storage
description: Move the Family Vault storage folder to another disk or folder, or debug a failed move. Use when a disk is full, or when files cannot be found after changing the folder.
---

# Move the storage folder

Code: `backend/src/modules/settings/storage-move.ts`. Guide: `docs/STORAGE_ARCHITECTURE.md`.

- Order: check the folder, block saving, copy, compare checksums, check that every file in the database is there, switch. Never change this order.
- The original files are never changed or deleted.
- After a move, `system_settings.storage_root` replaces `STORAGE_ROOT`.
- A new module that stores files must add its keys to `STORED_KEYS`, or its files are not checked.
- In a container the folder must be mounted, otherwise the app cannot write there.

Tests: `npx vitest run tests/integration/settings.test.ts -t moving`.
