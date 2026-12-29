---
name: commitments
description: Change or debug regular payments (commitments) in Family Vault, including the next date and reminders on the start page. Use when a payment is not shown as due, is shown too long, or the monthly amount is wrong.
---

# Commitments

Code: `CommitmentsService` in `apps/backend/src/modules/finances/`, `KINDS.commitments` in `apps/frontend/src/pages/finances.page.js`.

- `dueOn` comes from the newest payment, even when that has no next date, or else from the commitment. Nothing is due after `endsOn`.
- The page fills in the next date with `addMonths()`, which keeps to the last day of short months.
- Amounts are spread over months with `MONTHS_BETWEEN`.

Tests: `npm test -- finances loans`, `npm run test:e2e -- finances`.
