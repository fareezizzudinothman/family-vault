# Health API

Public, no login. Responses never include causes, paths or host names; those are in the server log.

## GET /api/health/live

`200` while the process is running: `{ "data": { "status": "up" } }`

## GET /api/health/ready

`200` when the database and storage work, otherwise `503`. `database` is `setup_needed` when it runs but SQL patches are missing:

```json
{ "data": { "status": "down", "checks": { "database": "down", "storage": "up" } } }
```

When the database host does not answer, the response can take up to `DB_CONNECT_TIMEOUT_MS` (5 seconds).
