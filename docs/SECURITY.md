# Security

## Final audit (Phase 18, 2026-12-30)

- **Every route is checked.** A test reads the routes from the running app and fails if one is missing in the security lists. When it was added, it found seven routes that nobody had listed. All of them were already protected.
- **Families are separate.** In a temporary copy, the administrator of one family tried every route with an address of a record, with 110 records of another family: 20,350 requests. None succeeded, and the other family's data was unchanged.
- **Database.** Links between tables compare families where possible. The rest is checked by `npm run verify`. The app's account is not a superuser, cannot change tables, and cannot change or delete the activity log.
- **SQL.** Every place where text is put into a query was read again: only constants from the code, never input.
- **Packages.** `npm audit` reports nothing. One development tool was updated for a moderate problem that never reached the app.
- **Scan before publishing.** ClamAV found no malware in the code, the npm packages and the stored files. Gitleaks found no secrets in the Git history. Semgrep gave three warnings, none a real problem: a request to the local test server, and the host name in the Nginx example, which only answers for its own name. All npm packages have valid registry signatures.
- **Images.** Grype finds nothing in the app image: it gets the newest Alpine fixes, and npm and yarn are removed from it. Fixes only arrive with a new build (`docker compose build --pull --no-cache app`). The official `postgres:17-alpine` still has open findings in Kerberos (`krb5-libs`), which is not used here, and BusyBox. Run `docker compose pull postgres` regularly.
- **Behind Nginx.** Pretended addresses are ignored: six wrong passwords from faked addresses counted as one visitor and were blocked. Cookies are Secure with the `__Host-` prefix. Nginx keeps no private file on its disk and logs no search words.
- **Server container.** No capabilities, read-only, not root, limited memory and processes. It never receives the password of the database owner. It shares the network of the server and listens only on `127.0.0.1`.
- **Backups** are readable only by the user who made them, and are not encrypted. See `docs/deployment/BACKUP_AND_RECOVERY.md`.

This was done by the same developer that wrote the app. Nobody independent has tested it yet.

## Settings

- Only a Super Admin can change them by default, because they affect the server.
- The app name, logo, theme, date settings, enabled modules and shortest password length are readable without a login.
- The Settings page shows the database address, but never the password. The activity log does not contain folders.
- Passwords can never be shorter than 12 characters, and activity logging cannot be turned off.

## The installed app (Phase 17)

- The service worker answers only for files that the server lists: code, styles, fonts and symbols. All of them are public anyway. Requests to `/api` are never touched, so nothing private is kept on a device. A browser test looks into the browser's storage after private pages were opened.
- Nothing is stored while the app is used. The list is fixed for each version, and old versions are deleted.
- Without a connection the app shows no names or data, not even whether someone is logged in.
- `sw.js` is sent with `no-cache`, so a security fix reaches every device at its next start.
- The version is public. It says nothing about the family.

## Notes, inventory and subscriptions (Phase 15)

- A private note is only for whoever wrote it, not even for administrators. This is checked in one place, `maySee()`, which lists, single notes and every change go through. Calendar events use the same check.
- Notes are stored as plain text and drawn element by element, never as HTML. Links are only made from `http` and `https` addresses.
- Notes are not encrypted in the database. The form and the guide say not to write passwords, PINs or card numbers.
- Subscriptions need `subscriptions.view`, which viewers and children do not have. The inventory needs `property.view`.
- The app's database user may delete notes, because the trash can be emptied. Subscriptions and things can only be archived.

## Calendar and reminders (Phase 14)

- A private event is only for whoever added it, not even for administrators. Medical appointments need `calendar.medical`, which viewers and children do not have by default.
- Dates from other pages appear in the calendar, reminders and emails only for people who may see those pages.
- Reminder emails are off until someone turns them on for themselves. They contain only numbers, without names, titles or dates, and go only to the address of the account.
- What someone hid is stored as a hash, without its text.
- The job for emails runs inside the app, only while the module "Reminders" is on, and skips deactivated accounts. The log contains no addresses.

## Contacts and emergency (Phase 13)

- Emergency information needs `emergency.view`. Administrators and adults have it by default; viewers and children do not.
- The list of people contains nothing about health. Opening a page is logged with who, whose and when, but without its contents.
- Children's health and insurance are included only for people who may see those, and the page says when something was left out.
- No public links, QR codes or offline copies. "Print" makes a copy on paper, which the family has to keep safe.
- Contacts from other pages are shown only to people who may see those pages.
- Links to WhatsApp open in a new window and do not tell the other site where they came from.

## Finances (Phase 12)

- Finances need `finances.view`, which only administrators have by default, not even adults. An administrator can allow it per person.
- The overview includes property, vehicles and insurance only for people who may see those, and names what it left out.
- No connection to a bank, and no field for a PIN, password, card number or CVV. The API and the database accept only the last 4 digits of an account number.
- The start page shows payments that are due, but no totals. The activity log has no names or amounts.

## Property and assets (Phase 11)

- Properties and assets need `property.view`, which viewers and children do not have. This includes loans, title numbers and where valuables are kept.
- Linked photos and documents follow their own privacy. Someone who cannot see one is not told about it and cannot remove the link. The same goes for the linked policy without `insurance.view`.
- The activity log says that something changed, without names, addresses or amounts.

## Vehicles (Phase 10)

- Vehicles need `vehicles.view`, which viewers and children do not have. This includes loans and chassis numbers.
- The linked policy is only shown to people with `insurance.view`. Others cannot see, choose or remove it.
- Linked documents follow their own privacy, as for insurance.
- Loan references are allowed; the form warns against PINs and passwords.
- The activity log says that a vehicle changed, without its plate, numbers or amounts.

## Insurance (Phase 09)

- Policies need `insurance.view`, which viewers and children do not have.
- Linked documents follow their own privacy. Someone who cannot see a document is not told that it is linked, and cannot remove the link.
- The demo data tool uses a random password, refuses anything but a local database and app, and removes only the demo family.

## Children (Phase 08)

- Health records need the permission `children.medical`. Without it the answer leaves them out completely. School fees need `children.manage`.
- By default, viewers see growth, schools and milestones, and people with the role Child see nothing here.
- Health records are stored as plain text in the database, so protect the server disk and backups.
- The activity log says that a child's records changed, but not which kind or what they contain.
- A private photo on a milestone stays invisible to others.

## Photos and videos (Phase 07)

- Private photos, videos and albums are visible only to the person who added them.
- A private photo in a shared album stays hidden from others. Hidden items are never mentioned in counts, covers, tags or duplicates.
- Photos are shown as redrawn copies without hidden data. The original keeps it, including the location, and anyone who can see the photo can download it.
- Loading and adding pictures has its own limit of 3000 requests per minute per IP.

## Documents (Phase 06)

- Private documents are visible only to the person who added them, not even to administrators in the app. Someone with access to the server can still read the files.
- Shared identity, medical, financial and legal documents need their own permission.
- Files are stored under random names, are never public, and every view and download is logged without titles.
- File contents must match the extension. HTML and SVG are refused.
- Files opened directly in the browser are sandboxed and cannot run scripts.
- Files are not scanned for viruses.

## Personal data (Phase 04)

- ID and passport numbers need their own permission. They are stored as plain text in the database, so protect the server disk and backups.
- Photos are decoded and drawn again, which removes hidden data such as locations.
- The activity log names changed fields but not their contents.

## Access control (Phase 03)

- Every route with private data requires a permission, checked on the server on each request.
- Every query is limited to the caller's family. Other families' records look nonexistent.
- People can manage only lower roles, and cannot grant what they do not have or change their own access.
- The activity log is append-only for the application.
- `apps/tests/security/authorization.test.ts` lists every protected route and checks each one without a login and without permission.

## Login (Phase 02)

- Argon2id password hashes (64 MiB, 3 passes), upgraded at login if the settings change.
- Session, reset and recovery tokens are stored only as SHA-256 hashes, so a leaked backup cannot be used to log in.
- The cookie is HttpOnly and SameSite=Strict. In production it is also Secure with the `__Host-` prefix, so production needs HTTPS.
- Requests from other websites are rejected by checking `Sec-Fetch-Site` and `Origin`.
- Guessing limits are stored in the database and also hold for simultaneous requests.
- Login and password recovery do not reveal which accounts exist.
- Changing or resetting a password logs out other devices.
- Sensitive changes ask for the password again.
- Two-step secrets are encrypted with AES-256-GCM. Codes work once.

## Foundation (Phase 01)

- Database: parameterized queries, an app login that cannot change the schema, 15-second query limit.
- HTTP: Helmet headers, a content security policy without inline scripts, no framing (`X-Frame-Options: DENY` too), 300 API requests per minute per IP, 100 KB JSON limit.
- API responses are marked `no-store`.
- Errors shown to users are generic and carry a request ID. Details go to the server log.
- Logs leave out headers, bodies and query strings.
- Settings errors name the variable but never its value.
- Only `apps/frontend/public` and `apps/frontend/src` are served.
- In development, the app and database listen on `127.0.0.1` only.
- The container runs as a non-root user with a read-only filesystem and no capabilities.
- `.env`, storage and backups are ignored by Git.

## Not in place yet

- Passwords are not checked against lists of leaked passwords.
- Encryption of stored files and backups is not planned in the master instructions; use disk encryption on the server.
