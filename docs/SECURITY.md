# Security

## In place (Phase 01)

- Database: parameterized queries, an app login that cannot change the schema, 15-second query limit.
- HTTP: Helmet headers, a content security policy without inline scripts, no framing, 300 API requests per minute per IP, 100 KB JSON limit.
- API responses are marked `no-store`.
- Errors shown to users are generic and carry a request ID. Details go to the server log.
- Logs leave out headers, bodies and query strings.
- Settings errors name the variable but never its value.
- Only `frontend/public` and `frontend/src` are served.
- In development, the app and database listen on `127.0.0.1` only.
- The container runs as a non-root user with a read-only filesystem and no capabilities.
- `.env`, storage and backups are ignored by Git.

## Not in place yet

- **No login or permissions.** Do not expose the app or enter family data. Phases 02 and 03 add these.
- CSRF protection comes with sessions in Phase 02.
- Audit log: Phase 03.
- Encryption of stored files and backups is not planned in the master instructions; use disk encryption on the server.
