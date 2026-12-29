---
name: dropdown
description: Add a button with a menu of actions in Family Vault. Use when a page has too many buttons, or when a menu does not open or close.
---

# Dropdown

Code: `apps/frontend/src/js/components/dropdown/`. `dropdown(label, [{ label, onSelect }])`.

For other content than actions use `popover(toggle, panel)` in the same folder.

It closes after a choice, with Escape, and when something else is pressed or focused. Keep the most used action as a normal button. Used for saving the family tree.

Tests: `npm run test:e2e -- tree`.
