---
name: manage-users
description: Change or debug Family Vault accounts, roles, activation and the Accounts page. Use when adding account features, creating the first account, or changing who can manage whom.
---

# Manage users

Code: `backend/src/modules/users/`, `frontend/src/pages/people.page.js`. API: `docs/api/users.md`.

- First account: `npm run user:create`. Everyone else joins through the `invite-member` function.
- Accounts are deactivated, never deleted.

## Rules

- Go through `UsersService.changeUser`. It locks the family, checks authority and runs in one transaction.
- A Super Admin manages everyone. Others manage only roles below their own. Nobody changes their own account.
- A family always keeps one active Super Admin.
- Every query includes `family_id`. An ID from another family gives 404, not 403.
- Record every change with `recordAudit` in the same transaction.

Tests: `npx vitest run tests/integration/users.test.ts tests/security/authorization.test.ts`.
