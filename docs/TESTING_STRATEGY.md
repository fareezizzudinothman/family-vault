# Testing Strategy

- `tests/unit`: settings, storage paths, error handling.
- `tests/integration`: real PostgreSQL and the real Express app.
- `tests/security`: headers, path traversal, log contents, rate limiting.
- `tests/e2e`: Playwright, in desktop and mobile Chromium.

Rules:

- Database tests use the in-memory `postgres-test` container, never the development server. Each test file creates its own temporary database there and drops it.
- Browser tests run the real server with its own temporary database, storage and outbox.
- File tests use temporary folders, never `storage/`.
- Every patch is applied and rolled back by `tests/integration/database.test.ts`.
- Coverage must stay at 80% or higher. The server entry point, command-line tool and cleanup job are excluded: the first two run as real processes in tests, and the cleanup query is tested directly.
- Never remove or skip a test to hide a failure.

`npm test` starts the test database. Stop it with `docker compose --profile test stop postgres-test`; it keeps nothing.

Do not start, stop or rebuild containers while browser tests run. That changes the network of the computer, Chrome cancels its requests with `ERR_NETWORK_CHANGED`, and random tests fail.
