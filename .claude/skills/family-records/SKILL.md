---
name: family-records
description: Add or change simple dated records that belong to something else in Family Vault, such as vaccinations of a child or payments of a policy. Use when a new module needs lists that can be added to, changed and deleted.
---

# Records that belong to something

Shared by children and insurance. Use it for the next modules, such as vehicle services.

- `backend/src/utils/records.ts`: list, insert, update and delete for any `RecordType`. Table and column names come only from code, never from a request. The family is part of every query.
- `backend/src/utils/fields.ts`: checks for text, dates, amounts and phone numbers.
- `frontend/src/js/components/record-list.js`: `recordSection()` shows a list with add, change and delete.

To add a kind: a patch for its table, a `RecordType` in the module's `*.schemas.ts`, a description in the page, a sample in its integration test and three routes in `tests/security/authorization.test.ts`.
