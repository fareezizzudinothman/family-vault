<div align="center">

<img src="docs/images/hero.webp" alt="Family Vault on a computer and a phone, with the family's figures, dates and photos" width="100%">

<h3>The people, papers, photos and policies of one family.<br>Private, organised, and on your own server.</h3>

[Look around](#look-around) &nbsp;·&nbsp; [Privacy](#private-by-design) &nbsp;·&nbsp; [Try it](#try-it-yourself) &nbsp;·&nbsp; [Roadmap](#roadmap) &nbsp;·&nbsp; [Documentation](#documentation)

</div>

<br>

Where is the birth certificate? When does the passport expire? Who is covered by which policy? Family Vault answers these questions in one place.

The start page shows what needs attention next, from an expiring licence to a vaccination that is due, next to the family, their birthdays and the newest photos.

## Look around

<sub>Everyone in these pictures is made up.</sub>

### Family

A profile for everyone, with contacts, closest relatives and a timeline of their life.

<img src="docs/images/family.webp" alt="A family member's profile with a timeline, and the list of family members on a phone" width="100%">

### Family tree

Several generations with photos. Point at someone to see their ancestors and descendants, drag to look around, and save the tree as an image or PDF.

<img src="docs/images/tree.webp" alt="The family tree with photos" width="100%">

### Documents

Certificates, passports and contracts, sorted by category. Search, tags, versions, expiry dates, previews, and a trash to restore from.

<img src="docs/images/documents.webp" alt="The document list with its categories" width="100%">

### Photos and videos

A timeline by month, albums, favourites and a slideshow. Albums can be shared with the family or kept private.

<img src="docs/images/photos.webp" alt="The photo timeline, and a single photo on a phone" width="100%">

### Children

Growth charts, vaccinations, school records, and the first steps and first words you want to remember.

<img src="docs/images/children.webp" alt="Growth charts of a child, and milestones on a phone" width="100%">

### Insurance

All policies, who they cover, what they cost, and when to renew them. Claims and payments stay with the policy.

<img src="docs/images/insurance.webp" alt="Insurance totals and cover per person, and a policy on a phone" width="100%">

### Vehicles

Road tax, insurance and the next service of every car, with its repairs, costs and loan.

<img src="docs/images/vehicles.webp" alt="A vehicle with its service history and costs, and the list of vehicles on a phone" width="100%">

### Property

Homes and land with their owners, value, loan, rent, bills and maintenance.

<img src="docs/images/property.webp" alt="A house with its value, bills and loan, and the list of properties on a phone" width="100%">

### Inventory and subscriptions

What is in the home, what it cost and when its warranty ends, and what every subscription costs in a year.

<img src="docs/images/inventory.webp" alt="The things in a home with their value and warranty, and subscriptions on a phone" width="100%">

### Finances

Net worth, loans and monthly costs on one page. Property, vehicles and insurance are counted by themselves.

<img src="docs/images/finances.webp" alt="What a family owns, owes and pays every month, and the balance of savings on a phone" width="100%">

### Contacts and emergencies

Everyone the family may need to call, and one page per person with allergies, medicines and who to reach. Each visit to an emergency page is logged.

<img src="docs/images/emergency.webp" alt="Emergency information of a person, and the contacts on a phone" width="100%">

### Calendar and reminders

Events, birthdays, renewals and payments in one calendar. The bell shows what to think of now, and reminder emails never contain names or details.

<img src="docs/images/calendar.webp" alt="A month in the calendar, and the reminders on a phone" width="100%">

### Notes

Shopping lists, recipes and plans, shared with the family or only for you.

<img src="docs/images/notes.webp" alt="Notes of a family, and a checklist on a phone" width="100%">

### Like an app

Install it on a phone or computer, with its own symbol. Take photos of documents with the camera. Nothing private is kept on the device, so without a connection it only says so and continues later.

### Your colours

Six colour themes, each in light and dark, behind the Theme button at the top right. Everyone chooses their own.

<img src="docs/images/themes.webp" alt="Two pages in the Forest and Plum themes" width="100%">

### Day and night

Light and dark, on a computer, tablet or phone. If your device asks for less motion, nothing moves.

<img src="docs/images/dark.webp" alt="The start page in dark mode" width="100%">

## Private by design

|                                       |                                                                                                                 |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Your own server**                   | Records and files stay on your disk. No cloud storage.                                                          |
| **Everyone sees their part**          | Five roles, from administrator to child, with permissions for each person. The server checks every request.     |
| **Careful logins**                    | Argon2id password hashing, optional two-step login, limits on failed attempts, and a list of logged-in devices. |
| **Extra protection where it matters** | Health records and identity, medical, financial and legal documents need their own permission.                  |
| **A record of activity**              | Administrators can see logins and changes.                                                                      |

More in [Security](docs/SECURITY.md).

## Try it yourself

You need Node.js 24 or newer, Docker with Compose, and OpenSSL.

```bash
git clone --branch feature/phase-17-pwa-mobile https://github.com/fareezizzudinothman/family-vault.git
cd family-vault
```

```bash
npm install
npm run setup:env    # creates .env with random passwords; never overwrites
npm run db:up        # starts PostgreSQL 17 on 127.0.0.1:55417
npm run db:apply -- 0001_core_foundation
npm run db:apply -- 0002_authentication
npm run db:apply -- 0003_user_management
npm run db:apply -- 0004_family_members
npm run db:apply -- 0005_documents
npm run db:apply -- 0006_system_settings
npm run db:apply -- 0007_gallery
npm run db:apply -- 0008_children
npm run db:apply -- 0009_insurance
npm run db:apply -- 0010_vehicles
npm run db:apply -- 0011_property
npm run db:apply -- 0012_finances
npm run db:apply -- 0013_contacts_emergency
npm run db:apply -- 0014_calendar_reminders
npm run db:apply -- 0015_notes_household
npm run user:create  # your own login; invite others from the Accounts page
npm run dev          # http://localhost:3100
```

Database tables are never created automatically: `db:apply` is a manual step. See [databases/DATABASE.md](databases/DATABASE.md).

After updating the code, run `npm run setup:env` again. It adds new settings and keeps existing values.

To run the app in a container instead of `npm run dev`: `docker compose --profile app up -d --build --wait`.

To look around with a made-up family, run `npm run demo:add` in a second terminal while the app is running. It prints a login.

<details>
<summary><b>More: another computer, demo data and all commands</b></summary>

<br>

### Continue on another computer

The code is at https://github.com/fareezizzudinothman/family-vault. Follow [prompt.md](prompt.md): it can be given to Claude Code, and also lists every step.

Git does not contain `.env`, the database, the files in `storage/` or the backups. Starting fresh needs none of them. To keep real data, copy them privately; `prompt.md` says how.

### Demo data

With the app running, `npm run demo:add` creates a made-up family and prints its login. `npm run demo:remove` deletes it again, and nothing else.

### Commands

- `npm test`: unit, integration and security tests, on an in-memory test database it starts itself
- `npm run test:coverage`: the same, failing below 80% coverage
- `npm run test:e2e`: browser tests (first time: `npx playwright install chromium`)
- `npm run typecheck`, `npm run lint`, `npm run format:check`: code checks
- `npm run db:apply -- <patch>`: manually apply one SQL patch to the local database
- `npm run db:backup`: dump the local database
- `npm run user:create`, `npm run user:recover`: manage logins on the server
- `npm run db:down`: stop the database, keeping its data
- `npm run screenshots -- <folder>`: picture every page with made-up data; `apps/scripts/readme-images.ts` turns them into the pictures above

</details>

## Roadmap

Family Vault is still being built and is **not ready for production yet**.

| Works now                      | Planned                                         |
| ------------------------------ | ----------------------------------------------- |
| Accounts and permissions       | Search across everything, optional AI assistant |
| Family members and family tree |                                                 |
| Documents                      |                                                 |
| Photos and videos              |                                                 |
| Children                       |                                                 |
| Insurance                      |                                                 |
| Vehicles                       |                                                 |
| Property                       |                                                 |
| Inventory and warranties       |                                                 |
| Subscriptions                  |                                                 |
| Finances                       |                                                 |
| Contacts and emergencies       |                                                 |
| Calendar and reminders         |                                                 |
| Notes                          |                                                 |
| Start page and settings        |                                                 |
| A guide on every page          |                                                 |
| Phone and tablet layouts       |                                                 |
| Installing it as an app        |                                                 |

Details: [roadmap](docs/ROADMAP.md) and [project status](docs/PROJECT_STATUS.md).

## Built with

TypeScript, Node.js 24, Express 5 and PostgreSQL 17, with parameterised SQL and no ORM. The interface is plain HTML, CSS and JavaScript, without a framework or build step. Tested with Vitest, Supertest and Playwright: 711 server tests and 60 browser tests.

## Documentation

<details>
<summary><b>All documents</b></summary>

<br>

- [Project status](docs/PROJECT_STATUS.md) and [roadmap](docs/ROADMAP.md)
- [Architecture](docs/ARCHITECTURE.md) and [coding conventions](docs/CODING_CONVENTIONS.md)
- [Database](databases/DATABASE.md) and [database changelog](databases/DATABASE_CHANGELOG.md)
- [Storage](docs/STORAGE_ARCHITECTURE.md), [security](docs/SECURITY.md), [testing](docs/TESTING_STRATEGY.md), [deployment](docs/DEPLOYMENT.md)
- Modules: [authentication](docs/modules/authentication.md), [user management](docs/modules/user-management.md), [family members](docs/modules/family-members.md), [family tree](docs/modules/family-tree.md), [documents](docs/modules/documents.md), [photos and videos](docs/modules/gallery.md), [children](docs/modules/children.md), [insurance](docs/modules/insurance.md), [vehicles](docs/modules/vehicles.md), [property and assets](docs/modules/property.md), [finances](docs/modules/finances.md), [contacts](docs/modules/contacts.md), [emergency information](docs/modules/emergency.md), [calendar](docs/modules/calendar.md), [reminders](docs/modules/reminders.md), [the app on phones](docs/modules/app.md), [notes](docs/modules/notes.md), [inventory](docs/modules/inventory.md), [subscriptions](docs/modules/subscriptions.md), [look and feel](docs/modules/look-and-feel.md), [settings and start page](docs/modules/settings.md)
- API: [health](docs/api/health.md), [authentication](docs/api/auth.md), [users](docs/api/users.md), [members](docs/api/members.md), [documents](docs/api/documents.md), [gallery](docs/api/gallery.md), [children](docs/api/children.md), [insurance](docs/api/insurance.md), [vehicles](docs/api/vehicles.md), [property and assets](docs/api/property.md), [finances](docs/api/finances.md), [contacts](docs/api/contacts.md), [emergency](docs/api/emergency.md), [calendar](docs/api/calendar.md), [reminders](docs/api/reminders.md), [notes](docs/api/notes.md), [subscriptions](docs/api/subscriptions.md), [settings](docs/api/settings.md)
- `.claude/skills/`: one skill per function, used by Claude Code
- [CLAUDE.md](CLAUDE.md): the owner's master instructions
- [Design system](docs/ui-ux/DESIGN_SYSTEM.md)

</details>
