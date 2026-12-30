# Testing Strategy

- `apps/tests/unit`: settings, storage paths, error handling.
- `apps/tests/integration`: real PostgreSQL and the real Express app.
- `apps/tests/security`: headers, path traversal, log contents, rate limiting, and every route of the app without a login and without permission. A new route must be added to a list in `authorization.test.ts`, or the test fails.
- `apps/tests/e2e`: Playwright, in desktop and mobile Chromium.

Rules:

- Database tests use the in-memory `postgres-test` container, never the development server. Each test file creates its own temporary database there and drops it.
- Browser tests run the real server with its own temporary database, storage and outbox.
- File tests use temporary folders, never `storage/`.
- Every patch is applied and rolled back by `apps/tests/integration/database.test.ts`.
- Coverage must stay at 80% or higher. The server entry point, command-line tool and cleanup job are excluded: the first two run as real processes in tests, and the cleanup query is tested directly.
- Never remove or skip a test to hide a failure.

Speed, measured on 2026-12-30 on the development computer with 30,000 photos, 5,000 documents, 100,000 activity entries, 2,000 notes and 1,500 events: every request took between 4 and 101 ms (median), and the start page 57 ms. Ten people opening four pages at once waited at most 0.3 seconds. The list of notes is sent completely, 2.5 MB for 2,000 notes. No index was missing.

`npm test` starts the test database. Stop it with `docker compose --profile test stop postgres-test`; it keeps nothing.

Do not start, stop or rebuild containers while browser tests run. That changes the network of the computer, Chrome cancels its requests with `ERR_NETWORK_CHANGED`, and random tests fail.
