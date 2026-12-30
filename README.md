<div align="center">

<img src=".github/images/hero.webp" alt="Family Vault on a computer and a phone, with the family's figures, dates and photos" width="100%">

<h3>The people, papers, photos and policies of one family.<br>Private, organised, and on your own server.</h3>

[Look around](#look-around) &nbsp;·&nbsp; [Privacy](#private-by-design) &nbsp;·&nbsp; [Try it](#try-it-yourself) &nbsp;·&nbsp; [Roadmap](#roadmap)

</div>

<br>

Where is the birth certificate? When does the passport expire? Who is covered by which policy? Family Vault answers these questions in one place.

The start page shows what needs attention next, from an expiring licence to a vaccination that is due, next to the family, their birthdays and the newest photos.

## Look around

<sub>Everyone in these pictures is made up.</sub>

### Family

A profile for everyone, with contacts, closest relatives and a timeline of their life.

<img src=".github/images/family.webp" alt="A family member's profile with a timeline, and the list of family members on a phone" width="100%">

### Family tree

Several generations with photos. Point at someone to see their ancestors and descendants, drag to look around, and save the tree as an image or PDF.

<img src=".github/images/tree.webp" alt="The family tree with photos" width="100%">

### Documents

Certificates, passports and contracts, sorted by category. Search, tags, versions, expiry dates, previews, and a trash to restore from.

<img src=".github/images/documents.webp" alt="The document list with its categories" width="100%">

### Photos and videos

A timeline by month, albums, favourites and a slideshow. Albums can be shared with the family or kept private.

<img src=".github/images/photos.webp" alt="The photo timeline, and a single photo on a phone" width="100%">

### Children

Growth charts, vaccinations, school records, and the first steps and first words you want to remember.

<img src=".github/images/children.webp" alt="Growth charts of a child, and milestones on a phone" width="100%">

### Insurance

All policies, who they cover, what they cost, and when to renew them. Claims and payments stay with the policy.

<img src=".github/images/insurance.webp" alt="Insurance totals and cover per person, and a policy on a phone" width="100%">

### Vehicles

Road tax, insurance and the next service of every car, with its repairs, costs and loan.

<img src=".github/images/vehicles.webp" alt="A vehicle with its service history and costs, and the list of vehicles on a phone" width="100%">

### Property

Homes and land with their owners, value, loan, rent, bills and maintenance.

<img src=".github/images/property.webp" alt="A house with its value, bills and loan, and the list of properties on a phone" width="100%">

### Inventory and subscriptions

What is in the home, what it cost and when its warranty ends, and what every subscription costs in a year.

<img src=".github/images/inventory.webp" alt="The things in a home with their value and warranty, and subscriptions on a phone" width="100%">

### Finances

Net worth, loans and monthly costs on one page. Property, vehicles and insurance are counted by themselves.

<img src=".github/images/finances.webp" alt="What a family owns, owes and pays every month, and the balance of savings on a phone" width="100%">

### Contacts and emergencies

Everyone the family may need to call, and one page per person with allergies, medicines and who to reach. Each visit to an emergency page is logged.

<img src=".github/images/emergency.webp" alt="Emergency information of a person, and the contacts on a phone" width="100%">

### Calendar and reminders

Events, birthdays, renewals and payments in one calendar. The bell shows what to think of now, and reminder emails never contain names or details.

<img src=".github/images/calendar.webp" alt="A month in the calendar, and the reminders on a phone" width="100%">

### Notes

Shopping lists, recipes and plans, shared with the family or only for you.

<img src=".github/images/notes.webp" alt="Notes of a family, and a checklist on a phone" width="100%">

### Like an app

Install it on a phone or computer, with its own symbol. Take photos of documents with the camera. Nothing private is kept on the device, so without a connection it only says so and continues later.

### Your colours

Six colour themes, each in light and dark, behind the Theme button at the top right. Everyone chooses their own.

<img src=".github/images/themes.webp" alt="Two pages in the Forest and Plum themes" width="100%">

### Day and night

Light and dark, on a computer, tablet or phone. If your device asks for less motion, nothing moves.

<img src=".github/images/dark.webp" alt="The start page in dark mode" width="100%">

## Private by design

|                                       |                                                                                                                 |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Your own server**                   | Records and files stay on your disk. No cloud storage.                                                          |
| **Everyone sees their part**          | Five roles, from administrator to child, with permissions for each person. The server checks every request.     |
| **Careful logins**                    | Argon2id password hashing, optional two-step login, limits on failed attempts, and a list of logged-in devices. |
| **Extra protection where it matters** | Health records and identity, medical, financial and legal documents need their own permission.                  |
| **A record of activity**              | Administrators can see logins and changes.                                                                      |

## Try it yourself

You need Node.js 24 or newer, Docker with Compose, and OpenSSL.

```bash
git clone --branch feature/clean-structure https://github.com/fareezizzudinothman/family-vault.git
cd family-vault
npm install
npm run setup        # makes the settings file with new passwords; never overwrites
npm run db:up        # starts PostgreSQL 17 on 127.0.0.1:55417
npm run db:setup     # creates the tables; asks for the name of the database: pdb
npm run user:create  # your own login; invite others from the Accounts page
docker compose --profile app up -d --build --wait
```

Then open http://localhost:3100. For development, `npm run dev` runs the app without a container.

**Passwords** are only in `databases/connection/database.conf` on your computer. Git ignores this file: never add it. Keep a copy in a password manager.

<details>
<summary><b>More: folders, commands, another computer, a server</b></summary>

<br>

### Folders

| Folder                  | What is inside                                          |
| ----------------------- | ------------------------------------------------------- |
| `apps/backend/`         | The server                                              |
| `apps/frontend/`        | The pages                                               |
| `apps/scripts/`         | Setup, tables of the database, backup and restore       |
| `databases/connection/` | Connection to PostgreSQL, and the private settings file |
| `storage/`              | Documents and photos of the family. Never in Git        |
| `.claude/`, `CLAUDE.md` | Instructions for Claude Code                            |

### Commands

- `npm run backup`: save the database and all files in `~/family-vault-backups`; `npm run backup:check` proves that the newest one can be restored
- `npm run restore -- <backup> <new database> <new folder>`: restore next to the current data, never over it
- `npm run verify`: compare all stored files with their records; changes nothing
- `npm run user:recover`: help someone who cannot log in
- `npm run db:apply -- <file.sql>`: change the tables; the app never does this by itself
- `npm run check`: check the code; `npm run format`: tidy it
- `npm run db:down`: stop the database, keeping its data

### Continue on another computer

Follow the steps above for an empty start. To keep the data, first copy `database.conf` and the newest backup privately, never through GitHub. Put the file in `databases/connection/`, leave out `db:setup` and `user:create`, and use `npm run restore`. It prints how to switch to the restored data.

### On a server

`docker-compose.prod.yml` is for the server. All steps, with Nginx and Cloudflare Tunnel, are in [the server guide](.claude/skills/server-setup/SKILL.md).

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

## Built with

TypeScript, Node.js 24, Express 5 and PostgreSQL 17, with parameterised SQL and no ORM. The interface is plain HTML, CSS and JavaScript, without a framework or build step.
