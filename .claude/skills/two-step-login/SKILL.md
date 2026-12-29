---
name: two-step-login
description: Change or debug Family Vault two-step login (TOTP codes and recovery codes). Use when codes are rejected, a phone was lost, or the encryption key changed.
---

# Two-step login

Code: `totp.ts`, and `beginMfaSetup`, `confirmMfaSetup`, `completeMfa`, `disableMfa` in `apps/backend/src/modules/auth/`.

- Codes are accepted 30 seconds early or late, and only once.
- All codes rejected: check the clock on the phone and the server.
- Lost phone: use a recovery code, or `npm run user:recover -- --disable-mfa` on the server.
- Secrets are encrypted with `APP_ENCRYPTION_KEY`. If that changes, codes stop working and each person must set it up again.
- It turns on in the same transaction that saves the recovery codes. Keep it that way.

Tests: `npm test -- integration/auth-mfa.test.ts apps/tests/unit/auth-crypto.test.ts`.
