---
name: document-vault
description: Change or debug Family Vault documents, including categories, tags, search, privacy, versions and trash. Use for the Documents pages, when a document is missing or hidden, or when adding a field or category.
---

# Document vault

Code: `apps/backend/src/modules/documents/`, `apps/frontend/src/pages/documents.page.js`. API: `docs/api/documents.md`.

## Rules

- Every query that finds documents uses the `VISIBLE` condition in `documents.repository.ts`. Never read a document without it.
- Private documents are visible only to the person who added them, not even to administrators.
- Shared identity, medical, financial and legal documents also need `documents.sensitive`.
- A hidden document answers 404, and is never mentioned in tags, duplicates or the activity log.
- The activity log never holds titles or file names.
- Deleting for good works only from the trash.

A new category needs a change in `CATEGORIES` in the schemas and the page, plus a database patch for the check constraint.

Tests: `npm test -- integration/documents.test.ts`, `npm run test:e2e -- documents`.
