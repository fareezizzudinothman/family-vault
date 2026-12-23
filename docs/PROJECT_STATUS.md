# Project Status

Last updated: 2026-12-23

- User verified phases: 01, 02, 03, 04, 05.
- Built and tested, awaiting verification: **06, Document Vault**, and **System Settings and Dashboard**.
- Phases advance automatically while all tests pass (owner decision, 2026-12-23).
- Test results: 303 unit, integration and security tests and 24 browser tests pass.
- Branches are local only.

## Waiting on the owner

- Apply the patches in `databases/patches/pending/` in number order. See [DATABASE.md](../databases/DATABASE.md). None is applied to the database `pdb` yet.
- Create the first account with `npm run user:create`.

## Open questions

- None.

## Known limitations

- Settings not built yet: language (only English exists), notifications (Phase 14), and requiring two-step login for everyone. Login attempt limits are fixed.
- The start page has no anniversaries yet, because marriage dates are not recorded. Photos, insurance, vehicles and events appear with their phases.
- The family tree does not tell half, step or adopted relatives apart.
- Text inside documents is not searched until OCR in Phase 16. HEIC photos can be stored but not previewed.
- Expiring documents are shown in the list; notifications come in Phase 14.
- Photos and insurance do not appear on profiles until their phases are built.
- iPhone photos in HEIC format are accepted only if the phone converts them to JPEG, which Safari normally does.
- People cannot change their own display name; an administrator can.
- Two-step setup shows a key to type or a link to tap, not a QR code.
- Real email needs SMTP settings. In development, messages are files in `outbox/`.
- Backups cover the local database only, are not scheduled, and do not copy files.
