# Architecture

A modular monolith: one Node.js process serves the API and the static frontend, with PostgreSQL and a local folder behind it.

```text
Browser -> Express -> /api/*   -> modules -> services -> PostgreSQL / storage folder
                   -> /, /src  -> apps/frontend/public, apps/frontend/src (static)
```

- `apps/backend/src/server.ts` starts the process: validates settings, opens the pool, checks storage, handles shutdown.
- `apps/backend/src/app.ts` builds the Express app without opening a port, so tests use the same app.
- `apps/backend/src/modules/<name>/` holds one feature each.
- `apps/backend/src/services.ts` makes the modules that use each other, once, for the web server and the background jobs in `apps/backend/src/jobs/`.
- `databases/connection/` is the only place that creates database connections.
- `apps/frontend/src/js/core/api.js` is the only place that calls the backend.

If the database or storage fails, the process keeps running, reports it through `/api/health/ready` and recovers by itself.

## Folders

```text
apps/                 everything that is the system
  backend/            server and API
  frontend/           pages, styles and scripts for the browser
  tests/              unit, integration, security and browser tests
  scripts/            setup and pictures
databases/            connection, schema, patches, demo data, backups and their scripts
docs/                 documentation; docs/deployment for the server
storage/              private files of the family, never in Git
Dockerfile, docker-compose.yml (development), docker-compose.prod.yml (server)
```

`package.json`, `tsconfig.json` and the lint and format settings stay in the main folder, because `databases/` contains code that uses the same packages. Settings for tests and the build are in `apps/`. Run every command from the main folder.

## Decisions

- **Sessions live in PostgreSQL**, not in signed tokens, so they can be ended at once.
- **Tests use a separate in-memory PostgreSQL.** On WSL, disk syncing made temporary databases take over 10 seconds.
- **Frontend has no build step.** Browsers load the ES modules directly.
- **The server writes the list of files into the service worker.** Without a build step nothing else could do it. The version is a checksum of all public files, so every change is a new version. Details: `docs/modules/app.md`.
- **Two database accounts.** The app's own login cannot change the schema, so automatic migration is impossible, not just forbidden.
- **Settings come from environment variables only** and are validated at startup.
- **TypeScript 6.0, not 7.** `typescript-eslint` does not support 7 yet.
- **On the server the app uses the network of the host.** One `DB_HOST` then works for the app and the scripts, also with a PostgreSQL that is already there. It listens only on `127.0.0.1`.
- **Restoring never overwrites.** It makes a new database and folder; switching is a change in `.env`.
- **Ports 3100 and 55417.** Other projects on the machine use the common ones.

## Differences from the recommended structure

- The owner asked for `apps/` around backend, frontend, tests and scripts (2026-12-29).
- Folders for later modules are created in the phase that needs them.
- `docs/DATABASE_CHANGELOG.md` points to the one in `databases/`, so there is a single copy.
