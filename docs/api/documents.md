# Documents API

Paths start with `/api/documents`. The permission is in brackets. Changes need documents.view and documents.manage. Documents the caller may not see answer `404`.

- `GET /` [documents.view]: `{ documents, total, pages, tags, usedBytes, limits }`. Filters: `search`, `category`, `tag`, `member`, `expiring` (days), `trashed`, `sort` (`newest`, `title`, `expiry`), `page`.
- `GET /:id` [documents.view]: `{ document }` with its versions
- `GET /:id/content?number=&download=true` [documents.view]: the file, by default the newest version
- `POST /uploads` [documents.manage]: the file as the request body, type `application/octet-stream`, with the encoded name in `X-File-Name`. `201 { upload }`
- `POST /` [documents.manage] `{ uploadId, allowDuplicate, ...details }`: `201 { id }`
- `POST /:id/versions` [documents.manage] `{ uploadId, allowDuplicate }`: `201`
- `PUT /:id` [documents.manage]: all details plus `version`. `204`
- `POST /:id/trash`, `/restore` [documents.manage]: `204`
- `DELETE /:id` [documents.manage, and documents.delete unless it is the caller's own private document]: only from the trash. `204`

Details: `title` and `category` (required), `description`, `issuedOn`, `expiresOn`, `visibility` (`family` or `private`), `tags`, `memberIds`.

Error codes: `DUPLICATE_FILE`, `UPLOAD_GONE`, `CHANGED_MEANWHILE`, `IN_TRASH`, `NOT_IN_TRASH`, `CONFLICT` (409), `NOT_YOURS` (403), `UNSUPPORTED_FILE` (415), `FILE_TOO_LARGE` (413), `TOO_MANY_UPLOADS` (429), `STORAGE_FULL` (507).
