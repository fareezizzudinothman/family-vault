---
name: login
description: Change or debug Family Vault login, logout, sessions, cookies or login blocking. Use for "cannot log in", "logged out too soon", "too many attempts", or changes to session length.
---

# Login and sessions

Code: `apps/backend/src/modules/auth/` (`auth.service.ts`, `login-throttle.ts`, `session-cookie.ts`), `apps/backend/src/middleware/authentication.ts`.

People log in with their username or email (`findUserByLogin`). `users.username` is empty until chosen, under My account or when accepting an invitation, and never contains `@`.

## Rules

- Same error for a wrong password, unknown username or email and deactivated account.
- Store only token hashes. Never log tokens, passwords or email addresses.
- Record the attempt before checking the password (`beginAttempt`), so simultaneous guesses count. Count by the email of the account, so username and email share one limit.
- Login always creates a new session token.

## Common problems

- "Too many attempts": 5 failures from one address block that account there for 15 minutes. Wait.
- Login works but is lost at once: in production the cookie needs HTTPS.
- Session length: `SESSION_IDLE_MINUTES` and `SESSION_MAX_HOURS` in `databases/connection/database.conf`.
