---
name: audit-log
description: Record or show activity in the Family Vault audit log. Use when a new feature changes data, or when someone asks who did what and when.
---

# Audit log

Code: `apps/backend/src/modules/audit/audit.repository.ts`, `apps/frontend/src/pages/activity.page.js`.

## Record an action

1. Call `recordAudit(db, { familyId, actorId, action, target, details, ip })` with the **transaction's** client, so the change and its record are saved together.
2. Name actions `module.verb_in_past`, for example `documents.deleted`.
3. Add a readable label to `ACTIONS` in `activity.page.js`.
4. `details` holds only what explains the action. Never passwords, tokens, codes, medical content or identity numbers.

The application cannot change or delete entries; the database refuses it. Reading needs `audit.view`.
