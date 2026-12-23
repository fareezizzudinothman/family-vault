# Storage Architecture

Files live on the local disk under `STORAGE_ROOT` (default `./storage`). Git ignores the contents.

## Built in Phase 01

`backend/src/services/storage/local-storage.service.ts`:

- `resolve(key)`: turns a stored key into a path and rejects anything that would leave the root.
- `ensureStructure()`: creates missing subfolders at startup. It never deletes, and it will not create a missing root, because that usually means a disk is not mounted.
- `verifyStoragePath()`: checks the folder exists, is readable and writable, and that a test file can be written, read and deleted.
- `checkHealth()`: a lighter check used by the health endpoint.

The app refuses to start if the storage root overlaps the public `frontend/` folder.

## Built in Phase 04

- `saveFile()`: writes to `temp/` first, then moves the finished file to its random name.
- `getFile()` and `deleteFile()`.
- Used for profile photos in `profiles/`.

## Not built yet

- Trash, versions, duplicates and general file validation (Phase 06), thumbnails (Phase 07). `MAX_FILE_SIZE` is validated but unused until then; profile photos have their own 15 MB limit.
- Changing the storage root from System Settings, with verified copying. The roadmap does not assign System Settings to a phase; see [PROJECT_STATUS.md](PROJECT_STATUS.md).
