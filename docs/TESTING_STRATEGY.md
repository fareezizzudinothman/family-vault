# Testing Strategy

- `tests/unit`: settings, storage paths, error handling.
- `tests/integration`: real PostgreSQL and the real Express app.
- `tests/security`: headers, path traversal, log contents, rate limiting.
- `tests/e2e`: Playwright, in desktop and mobile Chromium.

Rules:

- Database tests create a temporary `family_vault_test_*` database and drop it. They refuse to run against a non-local server.
- File tests use temporary folders, never `storage/`.
- Every patch is applied and rolled back by `tests/integration/database.test.ts`.
- Coverage must stay at 80% or higher. `server.ts` is excluded because it is run for real by the browser tests.
- Never remove or skip a test to hide a failure.

If a test run is killed, a temporary database may remain. It is harmless.
