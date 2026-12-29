---
name: drawer
description: Show a short form in a side panel in Family Vault, at the bottom on phones. Use when adding or changing something small without leaving the page.
---

# Drawer

Code: `apps/frontend/src/js/components/drawer/`. `openDrawer({ title, content })` returns a function that closes it.

- Used by `recordSection()` for children's records, claims and payments.
- Escape and the close button close it. Pressing outside does nothing, so typed text is not lost.
- Close it before drawing the page again.
- Long forms belong on their own page or in a `wizard`.

Tests: `npm run test:e2e -- insurance children`.
