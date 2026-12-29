---
name: emergency
description: Change or debug emergency information in Family Vault, including allergies, conditions, medicines, who to call, printing and the log of who opened it. Use when something is missing on an emergency page, someone can or cannot see it, or when adding a field.
---

# Emergency information

Code: `apps/backend/src/modules/emergency/`, `apps/frontend/src/pages/emergency.page.js`, print style at the end of `css/layout.css`. Rules: `docs/modules/emergency.md`. API: `docs/api/emergency.md`.

- Built on `OwnedItems` (skill `owned-item`), but `GET /` and `GET /:id` are replaced in `emergency.routes.ts`: the list must never contain health information, and every visit must be logged by `open()`.
- What another page already knows is read from there and not entered twice. When it is left out because of permissions, add it to `missing`: an incomplete page must say so.
- Never write health details to the activity log. Never add public links, QR codes or offline copies.
- A new field goes in a patch, the schema, `EMERGENCY_COLUMNS`, `findProfiles`, `emergencySchema` and the form. Check the printed page too.

Tests: `npm test -- emergency`, `npm run test:e2e -- emergency`.
