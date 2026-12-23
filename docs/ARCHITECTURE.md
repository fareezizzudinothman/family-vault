# Architecture

A modular monolith: one Node.js process serves the API and the static frontend, with PostgreSQL and a local folder behind it.

```text
Browser -> Express -> /api/*   -> modules -> services -> PostgreSQL / storage folder
                   -> /, /src  -> frontend/public, frontend/src (static)
```

- `backend/src/server.ts` starts the process: validates settings, opens the pool, checks storage, handles shutdown.
- `backend/src/app.ts` builds the Express app without opening a port, so tests use the same app.
- `backend/src/modules/<name>/` holds one feature each.
- `databases/connection/` is the only place that creates database connections.
- `frontend/src/js/core/api.js` is the only place that calls the backend.

If the database or storage fails, the process keeps running, reports it through `/api/health/ready` and recovers by itself.

## Decisions

- **Sessions live in PostgreSQL**, not in signed tokens, so they can be ended at once.
- **Tests use a separate in-memory PostgreSQL.** On WSL, disk syncing made temporary databases take over 10 seconds.
- **Frontend has no build step.** Browsers load the ES modules directly.
- **Two database accounts.** The app's own login cannot change the schema, so automatic migration is impossible, not just forbidden.
- **Settings come from environment variables only** and are validated at startup.
- **TypeScript 6.0, not 7.** `typescript-eslint` does not support 7 yet.
- **Ports 3100 and 55417.** Other projects on the machine use the common ones.

## Differences from the recommended structure

- Folders for later modules are created in the phase that needs them.
- `docs/DATABASE_CHANGELOG.md` points to the one in `databases/`, so there is a single copy.
- The PWA manifest and service worker arrive in Phase 17.
