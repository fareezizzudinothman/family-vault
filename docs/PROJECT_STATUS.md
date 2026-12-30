# Project Status

Last updated: 2026-12-30

- User verified phases: 01, 02, 03, 04, 05.
- Built and tested, awaiting verification: **06, Document Vault**, **System Settings and Dashboard**, **07, Photo and Video Gallery**, **08, Children Management**, **09, Insurance Management**, **10, Vehicle Management**, **11, Property and Assets**, **12, Financial Management**, **13, Contacts and Emergency**, **14, Calendar and Reminders**, **15, Notes and Household Information**, **17, PWA and Mobile Optimization** and **18, Final Security and Production Readiness**, with demo data. The owner approved the premium interface on 2026-12-28 and asked for more themes, which are built.
- Phases advance automatically while all tests pass (owner decision, 2026-12-23).
- Test results: 732 unit, integration and security tests and 60 browser tests pass.
- Everything up to `feature/phase-17-pwa-mobile` is on GitHub. Phase 18 is on `feature/phase-18-production-readiness`, only on this computer.
- Nothing is deployed. The move to a server was rehearsed in temporary containers: `docs/DEPLOYMENT.md`.
- Phase 16, Global Search and AI, is postponed by the owner.

## Waiting on the owner

- Try the app and verify the phases above.
- Decide on the choices under "Before moving" in `docs/DEPLOYMENT.md`.

## Open questions

- None.

## Known limitations

- Settings not built yet: language (only English exists) and requiring two-step login for everyone. Login attempt limits are fixed.
- Wedding anniversaries are added as events, because the family tree does not record marriage dates.
- One day of a repeating event cannot be moved or cancelled on its own. The calendar cannot be connected to Google Calendar or a phone.
- Reminders are in the app and by email; there are no messages on the phone yet. Emails need a mail server, and were tested only with a pretended one.
- The family tree does not tell half, step or adopted relatives apart.
- Text inside documents is not searched until OCR in Phase 16. HEIC photos can be stored but not previewed.
- Growth charts show the child's own measurements, without comparison curves for other children.
- Records about children are deleted at once, without a trash. The app asks first.
- Children's records have no file attachments. Store letters and results under Documents and choose the child there.
- Insurance claims and payments are deleted at once, without a trash. The app asks first.
- Vehicle records are deleted at once, without a trash. A vehicle has one loan and one policy, and no photos. What is left of a loan is an estimate: payments left times the monthly amount, without interest rules of the bank.
- Property records are deleted at once, without a trash. A property has one loan, one policy and one rental contract at a time. Bills do not move to their next date by themselves: change it after paying.
- A property's documents are chosen from the category Property. Assets offer only the newest documents.
- Finance records are deleted at once, without a trash. Totals are for today only: net worth over time is not kept. All amounts are in one currency. A loan without a balance from the bank is an estimate without interest.
- Emergency information needs the internet and a login; keep a printed copy. Its records are deleted at once, without a trash. Allergies and medicines of children are changed under Children.
- Favourite contacts are the same for the whole family. Contacts taken from other pages cannot be favourites. A contact offers only the newest documents to link.
- Tested as a phone only in Chrome on a computer, not on a real iPhone or Android phone. Installing on a phone needs the app on an HTTPS address.
- Without a connection the app opens but shows no information and saves nothing, because private data is never kept on a device. This includes emergency information.
- The installed app is always called Family Vault with its own symbol, also when another name or logo is chosen in Settings.
- The camera button takes one photo at a time, and pages are not joined into one PDF.
- Notes use small marks for bold words and lists, with buttons and a preview, instead of formatting inside the field. Two people cannot write in one note at the same time: the second one is asked to reload. Notes are not encrypted in the database.
- Subscriptions have no list of past payments, and monthly ones are not in the calendar. A subscription that was also entered as a commitment counts twice.
- Warranties are part of the inventory, and both are turned on and off together.
- Payments of commitments are recorded by hand. A reminder continues only if the next date is filled in.
- Guides are in English only, like the rest of the app.
- The chosen theme is kept in each browser, not in the account.
- Premium payments are recorded by hand; the app does not remind about each one.
- HEIC photos cannot be used as a profile photo or in the gallery. iPhones normally convert them to JPEG when uploading from Safari.
- Videos are not converted. Some, such as HEVC from iPhones, do not play in every browser and then also have no thumbnail. They can be downloaded.
- Originals and videos keep hidden data such as the location; only the smaller copies do not.
- Face recognition is not built.
- People cannot change their own display name; an administrator can.
- Two-step setup shows a key to type or a link to tap, not a QR code.
- Real email needs SMTP settings. In development, messages are files in `outbox/`.
- Backups are not encrypted. On the server a timer must be set by hand, and nothing reports a failed backup.
- Not rehearsed: a real server restart, a real Cloudflare Tunnel, a real mail server, real phones, and PostgreSQL on another computer with encryption.
- Cloudflare's free plan accepts at most 100 MB per upload, so larger videos can only be added at home.
- All notes are loaded at once. With thousands of notes the page gets slower.
- The security audit was done by the developer, not by someone independent.
