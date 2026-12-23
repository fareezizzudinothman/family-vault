---
name: module-toggle
description: Turn Family Vault modules on or off, or make a new module optional. Use when a page is missing, an API answers MODULE_OFF, or when building a new module.
---

# Module toggle

To make a module optional:

1. Add it to `MODULES` and `settingsSchema.modules` in `settings.schemas.ts`, and to `defaultSettings`.
2. Put `requireAuth, requireModule(settings, name)` before its routes in `app.ts`.
3. Add `module: name` to its entry in `NAV` in `main.js`, and its name to `settings.page.js` and `core/settings.js`.
4. Skip its background jobs while it is off. See `cleanup.job.ts`.
5. Leave it out of the start page while it is off.

Data is never deleted. No module depends on another yet; when one does, refuse to turn off what it needs.
