---
name: family-records
description: Add or change simple dated records that belong to something else in Family Vault, such as vaccinations of a child or payments of a policy. Use when a new module needs lists that can be added to, changed and deleted.
---

# Records that belong to something

Shared by children, insurance, vehicles, property and finances. If the thing itself is also new, start with skill `owned-item`.

- `apps/backend/src/utils/records.ts`: list, insert, update and delete for any `RecordType`. Table and column names come only from code, never from a request. The family is part of every query.
- `apps/backend/src/modules/records/owned-records.ts`: `OwnedRecords` adds the routes, owner check and activity log. Children have their own, because of permissions per kind.
- `apps/backend/src/utils/rows.ts`: add, change and archive the thing that owns the records.
- `apps/backend/src/utils/fields.ts`: checks for text, dates, amounts and phone numbers.
- `apps/frontend/src/js/components/record-list.js`: `recordSection()` shows a list with add, change and delete.

To add a kind: a patch for its table, a `RecordType` in the module's `*.schemas.ts`, a description in the page, a sample in its integration test and three routes in `apps/tests/security/authorization.test.ts`.
