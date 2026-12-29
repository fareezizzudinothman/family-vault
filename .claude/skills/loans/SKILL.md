---
name: loans
description: Change or debug loans in Family Vault, including payments, what is still to pay and its estimate. Use when "Still to pay" or a monthly payment looks wrong, also for housing and vehicle loans in the finances.
---

# Loans

- `apps/backend/src/modules/finances/loans.ts`: `outstandingOf()` and `monthlyOf()`, used for loans here and for those of properties and vehicles in the overview.
- `LoansService` in the same folder, `KINDS.loans` in `apps/frontend/src/pages/finances.page.js`.
- `apps/frontend/src/js/components/loan-card/`: the loan on a property or vehicle page, which shows all payments left with interest, so it can be higher. Change how payments are counted in both.

Order: the balance of the bank from the newest payment that has one, then payments left times the monthly payment (at most the amount borrowed, because they contain interest), then the amount less the payments. Payments after the newest balance do not lower it, because part of them is interest.

Tests: `npm test -- loans finances`.
