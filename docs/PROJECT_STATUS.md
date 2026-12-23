# Project Status

Last updated: 2026-12-23

- User verified phases: 01, 02.
- Built and tested, awaiting verification: **03, User Management and RBAC**, **04, Family Members**, and **05, Family Tree**.
- Phases advance automatically while all tests pass (owner decision, 2026-12-23).
- Test results: 218 unit, integration and security tests and 20 browser tests pass.
- Branches are local only.

## Waiting on the owner

- Apply the patches in `databases/patches/pending/` in number order. See [DATABASE.md](../databases/DATABASE.md). None is applied yet.
- Create the first account with `npm run user:create`.

## Open questions

- System Settings (section 8) and the Dashboard (module 1) have no phase in the roadmap.

## Known limitations

- The family tree does not tell half, step or adopted relatives apart.
- Documents, photos and insurance do not appear on profiles until their phases are built.
- iPhone photos in HEIC format are accepted only if the phone converts them to JPEG, which Safari normally does.
- People cannot change their own display name; an administrator can.
- Two-step setup shows a key to type or a link to tap, not a QR code.
- Real email needs SMTP settings. In development, messages are files in `outbox/`.
- Backups cover the local database only, are not scheduled, and do not copy files.
