# Project Status

Last updated: 2026-12-28

- User verified phases: 01, 02, 03, 04, 05.
- Built and tested, awaiting verification: **06, Document Vault**, **System Settings and Dashboard**, **07, Photo and Video Gallery**, **08, Children Management**, and **09, Insurance Management** with demo data. The second **interface redesign** (premium and calm, replacing the metro map) awaits approval: [report](ui-ux/FINAL_REDESIGN_REPORT.md). Phase 10 starts after that.
- Phases advance automatically while all tests pass (owner decision, 2026-12-23).
- Test results: 428 unit, integration and security tests and 32 browser tests pass.
- `feature/premium-redesign` is only local. Earlier work is on GitHub.

## Waiting on the owner

- Try the app, approve the redesign and verify the phases above.

## Open questions

- None.

## Known limitations

- Settings not built yet: language (only English exists), notifications (Phase 14), and requiring two-step login for everyone. Login attempt limits are fixed.
- The start page has no anniversaries yet, because marriage dates are not recorded. Vehicles and events appear with their phases.
- The family tree does not tell half, step or adopted relatives apart.
- Text inside documents is not searched until OCR in Phase 16. HEIC photos can be stored but not previewed.
- Expiring documents are shown in the list; notifications come in Phase 14.
- Growth charts show the child's own measurements, without comparison curves for other children.
- Records about children are deleted at once, without a trash. The app asks first.
- Children's records have no file attachments. Store letters and results under Documents and choose the child there.
- Insurance claims and payments are deleted at once, without a trash. The app asks first.
- Premium payments are recorded by hand; the app does not remind about each one.
- HEIC photos cannot be used as a profile photo or in the gallery. iPhones normally convert them to JPEG when uploading from Safari.
- Videos are not converted. Some, such as HEVC from iPhones, do not play in every browser and then also have no thumbnail. They can be downloaded.
- Originals and videos keep hidden data such as the location; only the smaller copies do not.
- Face recognition is not built.
- People cannot change their own display name; an administrator can.
- Two-step setup shows a key to type or a link to tap, not a QR code.
- Real email needs SMTP settings. In development, messages are files in `outbox/`.
- Backups cover the local database only, are not scheduled, and do not copy files.
