---
name: insurance
description: Change or debug insurance policies, claims, payments and cover totals in Family Vault. Use for the Insurance pages, when a total or renewal date looks wrong, or when adding a kind of insurance or a field.
---

# Insurance

Code: `apps/backend/src/modules/insurance/`, `apps/frontend/src/pages/insurance.page.js`. API: `docs/api/insurance.md`. Rules for totals: `docs/modules/insurance.md`.

- Claims and payments use the shared code of the `family-records` skill.
- A new category needs a database patch (check constraint), `insurance.schemas.ts` and the names in the page.
- Policies are ended, never deleted.
- Linked documents keep their own privacy. Saving must not remove links to documents the person cannot see.
- The activity log says that a policy changed, not which one by name.

Tests: `npm test -- integration/insurance.test.ts`, `npm run test:e2e -- insurance`.
