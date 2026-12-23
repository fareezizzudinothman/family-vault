---
name: system-settings
description: Change or debug the Family Vault Settings page, including app name, logo, time zone, theme, upload limits and session length. Use when adding a setting or when a changed setting has no effect.
---

# System settings

Code: `backend/src/modules/settings/`, `frontend/src/pages/settings.page.js`, `frontend/src/js/core/settings.js`. Table: `system_settings`, always one row.

- `SettingsService.current` holds the settings in memory. Read it at the moment of use and never copy a value at startup, so changes apply at once.
- To add a setting: extend `settingsSchema` and `defaultSettings`, then the page. No patch is needed; saved rows without it use the default.
- `publicSettings()` is readable without a login. Never put anything private there.
- Needs `settings.manage`, which only a Super Admin has by default.
- Passwords, SMTP and database settings stay in `.env`.

Tests: `npx vitest run tests/integration/settings.test.ts`, `npx playwright test settings`.
