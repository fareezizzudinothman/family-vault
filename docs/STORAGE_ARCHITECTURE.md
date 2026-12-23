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

## Built in Phase 06

- `receiveFile()`: streams an upload to `temp/` without holding it in memory, limits its size and calculates its SHA-256.
- `readEnds()`: reads the start and end of a file, to check its real type.
- `moveFile()` and `undoMove()`: move an upload to its folder, or back when saving fails.
- Documents are stored in `documents/`. The folder follows the category at the time of upload; later category changes do not move files.
- Versions are separate files. Trash is a mark in the database; files stay in place until someone deletes the document for good.
- If the server stops in the moment between moving a file and saving its record, the file stays without a record. Nothing removes such files automatically.

## Not built yet

- Thumbnails (Phase 07).
- A check that compares files with their records (Phase 18).
- Changing the storage root from System Settings, with verified copying. The roadmap does not assign System Settings to a phase; see [PROJECT_STATUS.md](PROJECT_STATUS.md).
