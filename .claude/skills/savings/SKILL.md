---
name: savings
description: Change or debug savings, investments, retirement funds and gold in Family Vault, including balances, gains and the balance chart. Use when a balance, gain or maturity date is wrong, or when adding a kind or field.
---

# Savings and investments

Code: `SavingsService` in `apps/backend/src/modules/finances/`, `KINDS.savings` and `FORMS.savings` in `apps/frontend/src/pages/finances.page.js`.

- Built on `OwnedItems` (`modules/records/owned-items.ts`), like property, loans and commitments.
- The newest balance by date counts, or else what was paid in.
- Only the last 4 digits of an account number can be saved: checked by the API and by the database.
- A new field goes in a patch, the schema, `SAVING_COLUMNS`, the `SAVINGS` query, `savingSchema` and the form.

Tests: `npm test -- finances`.
