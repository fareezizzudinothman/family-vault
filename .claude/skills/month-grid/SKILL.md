---
name: month-grid
description: Show things by day in a month, a year or a list in Family Vault, with monthGrid, smallMonth and agenda. Use when a page needs a calendar view, or when a day, mark or week looks wrong.
---

# Month grid

Code: `apps/frontend/src/js/components/calendar/`.

- `monthGrid({ month, entries, selected, onSelect })`, `smallMonth({ month, entries, href })` and `agenda([[date, entries]])`. An entry is `{ title, detail, href, tone, icon, startsOn, endsOn, time }`.
- `gridRange(month)` gives the first and last day shown, so ask the server for that range.
- On phones the grid only has marks. Always show an `agenda` as well: it also holds the links for screen readers.
- Weeks start on Monday. Entries take the colour of their section with `tone`.

Tests: `npm run test:e2e -- calendar`.
