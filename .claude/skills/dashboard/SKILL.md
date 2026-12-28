---
name: dashboard
description: Change or debug the Family Vault start page. Use when adding a summary for a new module, or when a count, birthday or expiry date on the start page is wrong.
---

# Dashboard

Code: `backend/src/modules/dashboard/`, `frontend/src/pages/dashboard.page.js`.

- One request, `GET /api/dashboard`. Each part is included only with the right permission and while its module is on.
- Reuse the module's own queries, so its privacy rules apply here too.
- "Today" is the date in the time zone from the settings: `todayIn()`.
- Never return ID numbers.
- Anything with a date to act on goes into `collectDue()`, so there is one list, soonest first.
- A new module also gets a stop on the map: see the `route-map` skill.
- Colours and layout: `docs/modules/look-and-feel.md`.

Tests: `npx vitest run tests/integration/dashboard.test.ts`.
