---
name: subscriptions
description: Change or debug subscriptions in Family Vault, including the next renewal, costs per month and year, and reminders before they renew. Use when a renewal date or total is wrong, or a subscription is not in the reminders.
---

# Subscriptions

Code: `apps/backend/src/modules/subscriptions/`, `apps/frontend/src/pages/subscriptions.page.js`. Rules: `docs/modules/subscriptions.md`. API: `docs/api/subscriptions.md`.

- Built on `OwnedItems` (skill `owned-item`), without records.
- `renewsOn` is stored, `nextOn` is worked out from it with `nextTime()` in `calendar/recurrence.ts`. Do not write `nextOn` back.
- `summary()` leaves out monthly ones, so they are not in the reminders or the calendar.
- They are a part of the finances overview: `subscriptionLines()` in `finances.service.ts`.

Tests: `npm test -- subscriptions`, `npm run test:e2e -- subscriptions`.
