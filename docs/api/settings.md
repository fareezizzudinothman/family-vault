# Settings and dashboard API

Without a login:

- `GET /api/settings/public`: name, appearance, enabled modules, shortest password, logo version
- `GET /api/settings/logo`: WebP image

With `settings.manage`:

- `GET /api/settings`: `{ settings, version, supportedExtensions }`
- `PUT /api/settings` `{ version, settings }`: all settings. `204`
- `PUT /api/settings/logo`: the picture as the request body. `DELETE` removes it. `204`
- `GET /api/settings/system`: state of the database and storage
- `POST /api/settings/storage/check` `{ path }`: `{ path, files, bytes, freeBytes }`
- `POST /api/settings/storage/move` `{ path }`: starts copying. `202`
- `GET /api/settings/storage/move`: progress

With any login:

- `GET /api/dashboard`: `members`, `identifications`, `documents` and `activity`. Parts the caller may not see are left out.

Error codes: `CHANGED_MEANWHILE`, `MOVE_RUNNING` (409), `INVALID_PATH`, `INVALID_PHOTO` (400), `MODULE_OFF` (403), `STORAGE_BUSY` (503).
