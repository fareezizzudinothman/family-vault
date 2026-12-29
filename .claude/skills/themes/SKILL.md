---
name: themes
description: Add or change the colour themes and the Theme button at the top right of Family Vault. Use when a colour looks wrong in one theme, a choice is not kept, or a new theme is wanted.
---

# Themes

Navy is in `apps/frontend/src/css/tokens.css`, the others in `themes.css`. Logic: `apps/frontend/src/js/core/theme.js`. Button: `components/theme-picker/`, beside the Guide button.

- To add one: a `[data-theme='name']` block with the same names as the others, and an entry in `COLOURS`.
- Every colour has a light and a dark value. Text needs a contrast of 4.5 to 1 on `--bg`, `--side`, `--surface` and `--subtle`, and `--field` 3 to 1. Calculate it.
- `--ok`, `--warn` and `--bad` stay the same in every theme.
- The choice is in the browser's storage under `theme`. `theme-start.js` applies it before the page is drawn, so it does not flash.
- "Automatic" follows the Appearance setting of the administrator, and then the device.
- A component that looks the same in every theme has a fixed colour in its CSS: use a token.

Tests: `npm run test:e2e -- theme`.
