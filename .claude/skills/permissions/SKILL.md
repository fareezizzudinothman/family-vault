---
name: permissions
description: Add or change Family Vault permissions and protect API routes. Use whenever a new module or endpoint is added, or when someone should or should not see something.
---

# Permissions

Code: `apps/backend/src/modules/users/permissions.ts`, `requirePermission` in `apps/backend/src/middleware/authentication.ts`.

A person's permissions are the defaults of their role plus individual exceptions in `user_permissions`. A Super Admin has all of them. They are read on every request, so changes apply at once.

## Add a permission

1. Add `'module.action': 'Plain description'` to `PERMISSIONS`. The Accounts page shows it automatically.
2. Add it to the right roles in `ROLE_DEFAULTS`. Leave it out when unsure.
3. Put `requirePermission('module.action')` on every route that needs it.
4. Add each new route to `ROUTES` in `apps/tests/security/authorization.test.ts`.
5. Hide links in `apps/frontend/src/js/main.js`. That is convenience only; the server decides.

Tests: `npm test -- unit/permissions.test.ts apps/tests/security/authorization.test.ts`.

`apps/tests/security/authorization.test.ts` reads every route from the running app. A new route must be added to one of its lists (`ROUTES`, `READABLE`, `LOGIN_ONLY` or `PUBLIC`), or the test fails. Keep `PUBLIC` as short as possible.
