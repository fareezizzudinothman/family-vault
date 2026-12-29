---
name: network-status
description: Change or debug what Family Vault shows without a connection, including the message, the offline page and continuing by itself. Use when the message stays, does not appear, or a page is lost after an interruption.
---

# Network status

Code: `apps/frontend/src/js/core/network.js`, `showOffline()` and `start()` in `js/main.js`.

- `core/api.js` reports every request without an answer as `server-unreachable`. The message stays until `/api/health/live` answers: asked when the browser is online again, every 15 seconds, and with "Try again".
- Only the offline page is opened again by itself. A form is never redrawn, so nothing typed is lost.
- `started` is false until the server has said who is logged in. Then the offline page is shown and not the login form.
- Messages use `notice(key, text, actions)` from the toast component (skill `toast`).

Tests: `npm run test:e2e -- app.spec status`.
