---
name: due-list
description: Show things with a date to act on in Family Vault, such as expiry, renewal and birthdays. Use when a module has dates, or when "in 5 days" or its colour is wrong.
---

# Due list

`dueList(items)` and `dueGroups(items)` in `apps/frontend/src/js/components/due-list/`. Items: `{ tone, icon, href, title, what: [upcoming, missed], date, happy, action }`. `dueItem()` in `due-items.js` makes them from the dates of the server.

- Red is late, amber is within 30 days. `dueGroups` divides into Overdue, Next 30 days and Later.
- Used on the start page (`collectDue()`) and for the important dates of a child.
- Sort by date before passing them.

Tests: `npm test -- unit/start-page.test.ts`.
