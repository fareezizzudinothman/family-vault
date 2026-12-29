---
name: navigation
description: Change or debug the Family Vault menu, including the bottom bar and Menu button on phones. Use when adding a page to the menu or when a page is missing from it.
---

# Navigation

Code: `NAV` and `PAGES` in `apps/frontend/src/js/main.js`, `components/navigation/navigation.js`, `components/icons.js`, `components/navigation/navigation.css`.

- A menu entry has a path, label, group, icon, tone, and optionally a permission and module. Entries with `bar` are in the bottom bar on phones; if someone may not see one, the next entry takes its place.
- Hiding an entry is not protection. The API checks permissions itself.
- A new section accent is a `tone-` class in `tokens.css` with one `--tone` for light and dark.
- The name and Log out are not part of the menu: `#user` in `index.html`.
- Browser tests open pages with `openPage()` from `apps/tests/e2e/navigation.ts`, which also works on phones.

Tests: `npm run test:e2e -- insurance people`.
