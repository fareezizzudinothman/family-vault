---
name: property
description: Change or debug properties, owners and shares, rent, housing loans, bills and home maintenance in Family Vault. Use for the Property pages, when a value, monthly total or due date looks wrong, or when adding a field.
---

# Property

Code: `apps/backend/src/modules/property/`, `apps/frontend/src/pages/property.page.js`, `components/property-card/`. API: `docs/api/property.md`. How values and totals are worked out: `docs/modules/property.md`.

- Properties and assets are built on `OwnedItems` (skill `owned-item`), with their own parts in `PropertyService` or `AssetService`.
- A new column goes in a database patch, the schema, `PROPERTY_COLUMNS` (numbers also in `NUMBERS`) and a step of the form.
- `usage: 'rented'` means that the family is the tenant, so its value and loan are left out of the totals.
- Someone without `insurance.view` never sees the linked policy, and saving must not remove it.
- Values, loans, rent and bills are also counted under Finances (skill `finances`).
- The loan card is shared with vehicles: `components/loan-card/`.

Tests: `npm test -- integration/property.test.ts`, `npm run test:e2e -- property`.
