---
name: upload-document
description: Change or debug file uploads in Family Vault, including accepted file types, size limits, duplicates and unfinished uploads. Use when a file is refused, an upload fails, or another module needs uploads.
---

# Upload a document

1. `POST /api/documents/uploads` streams the file to `storage/temp`, checks it, and returns an upload ID.
2. `POST /api/documents` or `/:id/versions` moves it to its folder and saves the records in one transaction. If that fails, the file goes back and the upload can be used again.

- Accepted types: `FILE_TYPES` and `CHECKS` in `apps/backend/src/services/storage/file-type.ts`. The contents must match the extension; what the browser claims is ignored. Never accept HTML or SVG, because they can run scripts.
- Size limit: `MAX_FILE_SIZE` in `.env`.
- Uploads stop when less than 500 MB plus one maximum file is free.
- The cleanup job removes uploads that were not saved within a day.
- Duplicates are found by SHA-256, only among documents the person may see.

Tests: `npm test -- unit/file-type.test.ts apps/tests/integration/documents.test.ts`.
