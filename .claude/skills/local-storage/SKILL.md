---
name: local-storage
description: Work with the Family Vault file storage folder and LocalStorageService. Use when saving, reading or checking files on disk, changing STORAGE_ROOT, or diagnosing storage errors.
---

# Local storage

Code: `apps/backend/src/services/storage/local-storage.service.ts`. Design: `docs/STORAGE_ARCHITECTURE.md`.

- Save with `saveFile(directory, extension, data)` and keep the returned key in the database. Read with `getFile(key)`, remove with `deleteFile(key)`.
- For large files use `receiveFile(stream, maxBytes)`, then `moveFile(key, directory, extension)`; undo with `undoMove`.
- Always get paths from `resolve(key)`. It rejects anything outside the root.
- Never return a physical path to the browser, and never put files under `apps/frontend/`.
- Never create a missing root: it usually means a disk is not mounted.
- Never move or delete existing files without the owner's approval.

Tests: `npm test -- unit/local-storage.test.ts`. They use temporary folders, never `storage/`.
