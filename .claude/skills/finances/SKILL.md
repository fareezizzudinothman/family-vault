---
name: finances
description: Change or debug the Finances overview in Family Vault, with net worth, what the family owns and owes, and monthly costs. Use when a total looks wrong, something is counted twice or missing, or another module should be counted.
---

# Finances overview

Code: `FinancesService.overview()` in `apps/backend/src/modules/finances/finances.service.ts`, `renderFinancesPage` in `apps/frontend/src/pages/finances.page.js`, `components/balance-sheet/`. How everything is worked out: `docs/modules/finances.md`. API: `docs/api/finances.md`.

- Other modules are asked through their services and only for people who may see them. Never read their tables here. Add a module with a `...Lines()` method that returns a `Part`, and to `missing`.
- Every new `kind` needs a group in the page (`ASSET_GROUPS`, `LOAN_GROUPS`, `MONTHLY_GROUPS`), or it is in the total but not in the list.
- `estimated` marks amounts nobody entered as such. Keep it honest.
- Never add online banking, PINs, card numbers or whole account numbers.

Tests: `npm test -- finances loans`, `npm run test:e2e -- finances`.
