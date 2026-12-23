# Project Status

Last updated: 2026-12-23

- Current phase: **02, Authentication**. Built and tested, awaiting owner verification.
- User verified phases: 01.
- Branch: `feature/phase-02-authentication`, local only.
- Test results: 132 unit, integration and security tests and 14 browser tests pass.

## Waiting on the owner

- Apply `0001_core_foundation`, then `0002_authentication`, and confirm both. See [DATABASE.md](../databases/DATABASE.md).
- Create an account with `npm run user:create`.
- Verify Phase 02.

## Open questions

- System Settings (section 8) and the Dashboard (module 1) have no phase in the roadmap. Suggestion: start System Settings in Phase 03, once administrators exist, and the Dashboard in Phase 04.

## Known limitations

- Every account is equal: roles, permissions and invitations are Phase 03.
- Accounts are created on the command line only.
- Two-step setup shows a key to type or a link to tap, not a QR code.
- Real email needs SMTP settings. In development, messages are files in `outbox/`.
- Backups cover the local database only, are not scheduled, and do not copy files.
