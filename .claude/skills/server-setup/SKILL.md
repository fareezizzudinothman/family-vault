---
name: server-setup
description: Change or explain how Family Vault runs on the owner's server, including docker-compose.prod.yml, .env.production.example, Nginx, Cloudflare Tunnel and updates. Use when a setting, port or service for the server changes, or the owner asks how to move or update the app.
---

# Server setup

Claude Code never connects to the server, deploys, or changes its Nginx or PostgreSQL. Only prepare files and explain; the owner does the steps.

- `docker-compose.prod.yml`: the app with the network of the server, listening on `127.0.0.1`. `COMPOSE_FILE` in `.env` selects it. PostgreSQL only with the profile `database`.
- A new setting goes in four places: `.env.example`, `.env.production.example`, both compose files (listed one by one, so the owner password never reaches the app).
- Raise `APP_VERSION` in `.env.production.example` with the version in `package.json`.
- Nginx sends exactly one address, so `TRUST_PROXY_HOPS=1`, with or without the tunnel.
- Guides: `docs/DEPLOYMENT.md` and `docs/deployment/`.

## Rehearse a change

Copy the project files to the scratch folder, run `bash apps/scripts/setup-env.sh production` there, set `COMPOSE_PROJECT_NAME`, other ports and temporary folders, and use a temporary PostgreSQL and Nginx. Never use the name, ports or folders of the running app. Remove everything afterwards.
