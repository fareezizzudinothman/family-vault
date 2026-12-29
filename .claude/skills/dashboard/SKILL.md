---
name: dashboard
description: Change or debug the Family Vault start page. Use when adding a summary for a new module, or when a count, birthday or expiry date on the start page is wrong.
---

# Dashboard

Code: `apps/backend/src/modules/dashboard/`, `apps/frontend/src/pages/dashboard.page.js`.

- One request, `GET /api/dashboard`. Each part is included only with the right permission and while its module is on.
- Reuse the module's own queries, so its privacy rules apply here too.
- "Today" is the date in the time zone from the settings: `todayIn()`.
- Never return ID numbers.
- Anything with a date to act on comes from `DatesService`, shared with the calendar and reminders: see the `calendar` skill to add one.
- A new module can get a figure in `keyFigures()`, which leads to its section.
- Dates are drawn by the `due-list` component. Colours and layout: the `design-system` skill.

Tests: `npm test -- integration/dashboard.test.ts`.
