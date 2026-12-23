# Family Vault

A private web application for one family's records: people, documents, photos, insurance, vehicles and more.

**Status:** Phase 01 (foundation) is built and awaiting owner verification. There is no login and no family data yet. See [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md).

## Run it locally

Needs Node.js 24+, Docker with Compose, and OpenSSL.

```bash
npm install
npm run setup:env    # creates .env with random passwords; never overwrites
npm run db:up        # starts PostgreSQL 17 on 127.0.0.1:55417
npm run dev          # http://localhost:3100
```

Database tables are never created automatically. See [databases/DATABASE.md](databases/DATABASE.md) for applying patches.

To run the app in a container instead of `npm run dev`: `docker compose --profile app up -d --build --wait`.

## Commands

- `npm test`: unit, integration and security tests (needs `db:up`)
- `npm run test:coverage`: the same, failing below 80% coverage
- `npm run test:e2e`: browser tests (first time: `npx playwright install chromium`)
- `npm run typecheck`, `npm run lint`, `npm run format:check`: code checks
- `npm run db:apply -- <patch>`: manually apply one SQL patch to the local database
- `npm run db:backup`: dump the local database
- `npm run db:down`: stop the database, keeping its data

## Documentation

- [Project status](docs/PROJECT_STATUS.md) and [roadmap](docs/ROADMAP.md)
- [Architecture](docs/ARCHITECTURE.md) and [coding conventions](docs/CODING_CONVENTIONS.md)
- [Database](databases/DATABASE.md) and [database changelog](databases/DATABASE_CHANGELOG.md)
- [Storage](docs/STORAGE_ARCHITECTURE.md), [security](docs/SECURITY.md), [testing](docs/TESTING_STRATEGY.md), [deployment](docs/DEPLOYMENT.md)
- [Health API](docs/api/health.md)
- [CLAUDE.md](CLAUDE.md): the owner's master instructions
