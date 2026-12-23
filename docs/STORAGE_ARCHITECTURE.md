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

## Built in Phase 07

- Photos: the unchanged original and a smaller WebP copy in `media/photos/`, a square thumbnail in `media/thumbnails/`.
- Videos: the original in `media/videos/`. The browser draws the thumbnail, because the server cannot decode videos.
- `getFile()` can read part of a file, which video players need.

## Not built yet

- A check that compares files with their records (Phase 18).

## Moving the storage folder

A Super Admin can do this under Settings, File storage. The new folder must exist, be empty, be writable, lie outside the project and have enough space. In a container it must also be mounted.

1. Saving is paused; reading still works.
2. Every file is copied and compared by checksum.
3. Every file in the database must be among the copies.
4. Only then the app switches. If anything fails, it keeps using the old folder.

The old folder is never changed. Delete it yourself once you are sure.

**To go back** without losing files added since the move, create another empty folder and move there. To return to `STORAGE_ROOT` exactly as it was before the move, stop the app and run the following as the database owner. Files added after the move are then not found.

```sql
UPDATE family_vault.system_settings SET storage_root = NULL;
```
