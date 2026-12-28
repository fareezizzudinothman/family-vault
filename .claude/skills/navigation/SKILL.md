---
name: navigation
description: Change or debug the Family Vault menu, including the bottom bar and Menu button on phones. Use when adding a page to the menu or when a page is missing from it.
---

# Navigation

Code: `NAV` and `PAGES` in `frontend/src/js/main.js`, `components/navigation/navigation.js`, `components/icons.js`, `components/navigation/navigation.css`.

- A menu entry has a path, label, icon, tone, and optionally a permission and module. The first four allowed entries are in the bottom bar on phones.
- Hiding an entry is not protection. The API checks permissions itself.
- A new section colour is a `tone-` class in `main.css`, with a light and a dark value that are readable as text.
- Browser tests open pages with `openPage()` from `tests/e2e/navigation.ts`, which also works on phones.

Tests: `npx playwright test insurance people`.
