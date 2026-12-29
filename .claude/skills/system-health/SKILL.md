---
name: system-health
description: Check or extend the Family Vault health endpoints and System status page. Use when the app says "Not available" or "Setup needed", when diagnosing startup problems, or when adding a health check.
---

# System health

- Endpoints: `GET /api/health/live`, `GET /api/health/ready`. Code: `apps/backend/src/modules/health/health.routes.ts`. Page: `apps/frontend/src/pages/status.page.js`.
- `database: setup_needed` means a patch in `databases/connection/required-patches.ts` is not applied. The owner applies it (see the `database-patch` skill).
- Responses carry only a state. The cause is in the server log, under the request ID.

## Diagnose

1. `curl -s localhost:3100/api/health/ready`
2. `docker compose ps` and `docker compose logs postgres --tail 20`
3. Read the app's log for `Database health check failed`, `Database patches are missing` or `Storage health check failed`.

## Test

`npm test -- integration/health.test.ts` (start `npm run test:db` first).
