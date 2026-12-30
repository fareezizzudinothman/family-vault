---
name: children
description: Change or debug children's records in Family Vault, including birth details, schools, fees, archiving and adding a new kind of record. Use for the Children pages, or when a child or record is missing.
---

# Children

Code: `apps/backend/src/modules/children/`, `apps/frontend/src/pages/children.page.js`.

A child is a family member with a row in `children`. Name and date of birth live in `family_members`.

The lists use the shared code of the `family-records` skill. To add a kind or field:

1. A database patch for the table or column.
2. `RECORD_TYPES` in `children.schemas.ts`: table, permission, columns, order and validation. Table and column names come only from there, never from a request.
3. `KINDS` in `children.page.js`, and `TABS` for a new kind.

The activity log must not say which kind of record changed.
