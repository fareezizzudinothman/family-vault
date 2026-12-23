# Project Status

Last updated: 2026-12-23

- User verified phases: 01, 02, 03, 04, 05.
- Built and tested, awaiting verification: **06, Document Vault**, **System Settings and Dashboard**, **07, Photo and Video Gallery**, and **08, Children Management**.
- Phases advance automatically while all tests pass (owner decision, 2026-12-23).
- Test results: 406 unit, integration and security tests and 28 browser tests pass.
- Branches are local only.

## Waiting on the owner

- Create the first account with `npm run user:create`.

## Open questions

- None.

## Known limitations

- Settings not built yet: language (only English exists), notifications (Phase 14), and requiring two-step login for everyone. Login attempt limits are fixed.
- The start page has no anniversaries yet, because marriage dates are not recorded. Insurance, vehicles and events appear with their phases.
- The family tree does not tell half, step or adopted relatives apart.
- Text inside documents is not searched until OCR in Phase 16. HEIC photos can be stored but not previewed.
- Expiring documents are shown in the list; notifications come in Phase 14.
- Growth charts show the child's own measurements, without comparison curves for other children.
- Records about children are deleted at once, without a trash. The app asks first.
- Children's records have no file attachments. Store letters and results under Documents and choose the child there.
- Insurance does not appear on profiles until its phase is built.
- HEIC photos cannot be used as a profile photo or in the gallery. iPhones normally convert them to JPEG when uploading from Safari.
- Videos are not converted. Some, such as HEVC from iPhones, do not play in every browser and then also have no thumbnail. They can be downloaded.
- Originals and videos keep hidden data such as the location; only the smaller copies do not.
- Face recognition is not built.
- People cannot change their own display name; an administrator can.
- Two-step setup shows a key to type or a link to tap, not a QR code.
- Real email needs SMTP settings. In development, messages are files in `outbox/`.
- Backups cover the local database only, are not scheduled, and do not copy files.
