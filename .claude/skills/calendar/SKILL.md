---
name: calendar
description: Change or debug the calendar in Family Vault, including events, repeating events, private and medical events, and dates taken from other pages. Use when an event or date is missing or on the wrong day, or when a new module has dates.
---

# Calendar

Code: `apps/backend/src/modules/calendar/`, `apps/frontend/src/pages/calendar.page.js`. Rules: `docs/modules/calendar.md`. API: `docs/api/calendar.md`.

- Built on `OwnedItems` (skill `owned-item`), without records. Every way to read an event goes through `maySee()`: `find`, `list` and `between`. A new query must use it too.
- `recurrence.ts` works with `YYYY-MM-DD` only, without time zones. Repeats are counted from the first day, so nothing shifts.
- **Dates of a new module:** give its service a `summary(auth, until, limit)`, add it to `parts()` and `flatten()` in `dates.service.ts` and to `SECTION_OF`, and add how it looks to `SOURCES` in `components/due-list/due-items.js`. It then appears on the start page, in the calendar and in the reminders.
- Never copy dates of other modules into `calendar_events`.
- Services are made once in `apps/backend/src/services.ts`, for the server and the background jobs.

Tests: `npm test -- recurrence calendar`, `npm run test:e2e -- calendar`.
