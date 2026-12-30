# Storage Architecture

Files live on the local disk under `STORAGE_ROOT` (default `./storage`). Git ignores the contents.

## Built in Phase 01

`apps/backend/src/services/storage/local-storage.service.ts`:

- `resolve(key)`: turns a stored key into a path and rejects anything that would leave the root.
- `ensureStructure()`: creates missing subfolders at startup. It never deletes, and it will not create a missing root, because that usually means a disk is not mounted.
- `verifyStoragePath()`: checks the folder exists, is readable and writable, and that a test file can be written, read and deleted.
- `checkHealth()`: a lighter check used by the health endpoint.

The app refuses to start if the storage root overlaps the public `apps/frontend/` folder.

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
- If the server stops in the moment between moving a file and saving its record, the file stays without a record. `npm run verify` lists such files; nothing removes them automatically.

## Built in Phase 07

- Photos: the unchanged original and a smaller WebP copy in `media/photos/`, a square thumbnail in `media/thumbnails/`.
- Videos: the original in `media/videos/`. The browser draws the thumbnail, because the server cannot decode videos.
- `getFile()` can read part of a file, which video players need.

## Built in Phase 18

- `npm run verify` compares every file with its record: missing, damaged (size and SHA-256) and unused files. It only reads. Code: `apps/backend/src/modules/integrity/`.
- Unused files are reported but never deleted.
- Backups contain the storage folder, without `temp/`.

## Where the folder is

The default is `storage/` in the project folder. The app cannot change it (owner decision, 2026-12-28; a setting for this existed before).

- `STORAGE_ROOT` in `.env`, for the container, `npm run dev` and backups. Inside the container the folder is called `/data/storage`.
- On the server: a full path such as `/opt/family-vault/storage`.

To use another folder, stop the app, copy everything in `storage/` there, change the setting, start the app and check that files open. Keep the old folder until then.

The column `system_settings.storage_root` is left over and not used.
