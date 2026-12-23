# Family Vault

A private web application for one family's records: people, documents, photos, insurance, vehicles and more.

**Status:** Phases 01 to 05 are verified. Phase 06 (documents), the settings, the start page, Phase 07 (photos and videos), Phase 08 (children) and Phase 09 (insurance) are built and awaiting owner verification. See [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md).

## Run it locally

Needs Node.js 24+, Docker with Compose, and OpenSSL.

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
npm run user:create  # your own login; invite others from the Accounts page
npm run dev          # http://localhost:3100
```

Database tables are never created automatically: `db:apply` is a manual step. See [databases/DATABASE.md](databases/DATABASE.md).

After updating the code, run `npm run setup:env` again. It adds new settings and keeps existing values.

To run the app in a container instead of `npm run dev`: `docker compose --profile app up -d --build --wait`.

## Continue on another computer

The project has no Git remote yet, so the code must be copied. On the old computer, with all work committed:

```bash
git bundle create ~/family-vault.bundle --all
```

Copy that file to the new computer (WSL Ubuntu), for example with a USB stick. Then:

```bash
mkdir -p ~/projects/mysystems/projects
git clone ~/family-vault.bundle ~/projects/mysystems/projects/family-vault
cd ~/projects/mysystems/projects/family-vault
git remote remove origin                    # it only points to the copied file
git log --oneline -3                        # should show the newest work
npx playwright install --with-deps chromium # only for the browser tests
```

Continue with "Run it locally" above, then add demo data if you like.

Git does not contain `.env`, the database, the files in `storage/` or the backups:

- **Starting fresh** needs none of them. `npm run setup:env` makes new passwords, so logins from the old computer do not exist on the new one.
- **To keep real data**, copy `.env`, a new backup from `npm run db:backup`, and the `storage/` folder privately. The same `.env` is needed, because it holds the key for two-step login. See [databases/DATABASE.md](databases/DATABASE.md) for restoring.

Do not work on both computers at once: without a remote, the changes have to be combined by hand.

## Demo data

With the app running, `npm run demo:add` creates a made-up family and prints its login. `npm run demo:remove` deletes it again, and nothing else.

## Commands

- `npm test`: unit, integration and security tests, on an in-memory test database it starts itself
- `npm run test:coverage`: the same, failing below 80% coverage
- `npm run test:e2e`: browser tests (first time: `npx playwright install chromium`)
- `npm run typecheck`, `npm run lint`, `npm run format:check`: code checks
- `npm run db:apply -- <patch>`: manually apply one SQL patch to the local database
- `npm run db:backup`: dump the local database
- `npm run user:create`, `npm run user:recover`: manage logins on the server
- `npm run db:down`: stop the database, keeping its data

## Documentation

- [Project status](docs/PROJECT_STATUS.md) and [roadmap](docs/ROADMAP.md)
- [Architecture](docs/ARCHITECTURE.md) and [coding conventions](docs/CODING_CONVENTIONS.md)
- [Database](databases/DATABASE.md) and [database changelog](databases/DATABASE_CHANGELOG.md)
- [Storage](docs/STORAGE_ARCHITECTURE.md), [security](docs/SECURITY.md), [testing](docs/TESTING_STRATEGY.md), [deployment](docs/DEPLOYMENT.md)
- Modules: [authentication](docs/modules/authentication.md), [user management](docs/modules/user-management.md), [family members](docs/modules/family-members.md), [family tree](docs/modules/family-tree.md), [documents](docs/modules/documents.md), [photos and videos](docs/modules/gallery.md), [children](docs/modules/children.md), [insurance](docs/modules/insurance.md), [look and feel](docs/modules/look-and-feel.md), [settings and start page](docs/modules/settings.md)
- API: [health](docs/api/health.md), [authentication](docs/api/auth.md), [users](docs/api/users.md), [members](docs/api/members.md), [documents](docs/api/documents.md), [gallery](docs/api/gallery.md), [children](docs/api/children.md), [insurance](docs/api/insurance.md), [settings](docs/api/settings.md)
- `.claude/skills/`: one skill per function, used by Claude Code
- [CLAUDE.md](CLAUDE.md): the owner's master instructions
