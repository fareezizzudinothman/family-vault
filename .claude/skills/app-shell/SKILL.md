---
name: app-shell
description: Change or debug the service worker, new versions and the version number of Family Vault. Use when a change is not shown in the browser, the update message is missing or comes back, or the app does not open offline.
---

# App shell and versions

Code: `apps/backend/src/modules/app-shell/`, `apps/frontend/public/sw.js`, `apps/frontend/src/js/core/app-shell.js`. Rules: `docs/modules/app.md`.

- The server lists the public files and adds the list to `sw.js`. New files are included by themselves; `KEPT` has the allowed endings.
- **Never keep answers of `/api`, and never store anything while the app is in use.** `apps/tests/e2e/app.spec.ts` checks it.
- A new version waits. `startNewestVersion()` uses it at the next start, before `takeToken()` reads an emailed link, because the page is loaded again. `watchVersions()` offers it while the app is open.
- A change is not shown? Load the page twice. `/version.json` shows what the server has, My account what the page runs.
- Raise `version` in `package.json` and `package-lock.json` with each phase. The checksum changes by itself.
- Browser tests block the service worker, except `app.spec.ts`.

Tests: `npm test -- app-shell`, `npm run test:e2e -- app.spec`.
