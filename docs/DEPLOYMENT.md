# Deployment

Nothing has been deployed. Production deployment is documented in Phase 18, after all phases are verified.

What already exists:

- `Dockerfile` builds a production image that runs as a non-root user.
- Health checks: `/api/health/live` (process running) and `/api/health/ready` (database and storage usable).
- `docker-compose.yml` is for local development only.

Settings to change in production: `NODE_ENV=production` (requires HTTPS for login), `APP_URL`, `APP_ENCRYPTION_KEY`, `MAIL_*` and `SMTP_*`, `STORAGE_ROOT`, `DB_*`, `DB_SSL=true` if the database is on another host, and `TRUST_PROXY_HOPS` set to the number of proxies in front of the app. With the wrong hop count, rate limiting sees the wrong IP address.
