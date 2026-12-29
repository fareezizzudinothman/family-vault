---
name: install-app
description: Change or debug installing Family Vault on a phone or computer, its name, symbol, shortcuts and colours. Use when the Install button is missing, the symbol looks wrong, or a shortcut should be added.
---

# Installing the app

Code: `apps/frontend/public/manifest.json`, `apps/frontend/public/icons/`, `apps/frontend/src/js/core/install.js`, `appSection()` in `pages/account.page.js`.

- `installState()` says what is possible: `installed`, `ready`, `apple` (only by hand in Safari), `insecure` (no HTTPS) or `other`. The browser decides when `ready` happens.
- `suggestInstall()` asks once on touch screens, remembered as `install-asked` in the browser.
- The PNG symbols are drawn from `icon.svg` with sharp: 192 and 512 as they are; `icon-maskable-512` and `apple-touch-icon` (180) without round corners and with the sign at 80%, because phones cut their own shape. Draw them again when `icon.svg` changes.
- The bar around the installed app follows the theme: `colourBrowser()` in `core/theme.js`.

Tests: `npm test -- app-shell`, `npm run test:e2e -- app.spec`.
