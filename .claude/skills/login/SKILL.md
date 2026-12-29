---
name: login
description: Change or debug Family Vault login, logout, sessions, cookies or login blocking. Use for "cannot log in", "logged out too soon", "too many attempts", or changes to session length.
---

# Login and sessions

Code: `apps/backend/src/modules/auth/` (`auth.service.ts`, `login-throttle.ts`, `session-cookie.ts`), `apps/backend/src/middleware/authentication.ts`. API: `docs/api/auth.md`. Details: `docs/modules/authentication.md`.

## Rules

- Same error for a wrong password, unknown email and deactivated account.
- Store only token hashes. Never log tokens, passwords or email addresses.
- Record the attempt before checking the password (`beginAttempt`), so simultaneous guesses count.
- Login always creates a new session token.

## Common problems

- "Too many attempts": 5 failures from one address block that account there for 15 minutes. Wait.
- Login works but is lost at once: in production the cookie needs HTTPS.
- Session length: `SESSION_IDLE_MINUTES` and `SESSION_MAX_HOURS` in `.env`.

Tests: `npm test -- integration/auth-login.test.ts apps/tests/security/auth.test.ts`.
