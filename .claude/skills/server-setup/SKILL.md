---
name: server-setup
description: Explain or change how Family Vault runs on the owner's server, including docker-compose.prod.yml, its settings, PostgreSQL, Nginx, Cloudflare Tunnel and updates. Use when the owner asks how to move or update the app, or when a setting, port or service for the server changes.
---

# Server setup

Claude Code never connects to the server, deploys, or changes its Nginx or PostgreSQL. Only prepare files and explain; the owner does the steps. The server needs Docker with Compose, Git and Bash, not Node.js.

## First installation

```bash
sudo mkdir -p /opt/family-vault && sudo chown "$USER" /opt/family-vault
git clone --branch <branch> https://github.com/fareezizzudinothman/family-vault.git /opt/family-vault/app
mkdir -m 750 /opt/family-vault/storage; mkdir -m 700 /opt/family-vault/backups
cd /opt/family-vault/app
bash apps/scripts/setup.sh production      # makes databases/connection/database.conf with passwords
nano databases/connection/database.conf    # APP_URL, APP_UID and APP_GID (id -u, id -g), STORAGE_ROOT, BACKUP_DIR
export COMPOSE_ENV_FILES=databases/connection/database.conf   # in every new terminal
docker compose up -d --wait postgres       # not with an existing PostgreSQL, see below
bash apps/scripts/apply-sql.sh --new       # all tables
docker compose pull app                    # the image from GHCR
docker compose up -d --no-build --wait app
curl http://127.0.0.1:3100/api/health/ready
docker compose run --rm app node dist/apps/backend/src/cli/user.js create
```

- The owner keeps a copy of `database.conf` in a password manager. It is not in the backups.
- To take data along: leave out the line for the tables and the first login, copy a full backup privately, set `APP_ENCRYPTION_KEY` to the old value, pull the image, then `bash apps/scripts/restore.sh <backup> pdb /opt/family-vault/storage`.
- The app needs HTTPS. Without it nobody can log in, except on `localhost`.
- Set up the nightly backup: skill `database-backup`.

## Existing PostgreSQL 17

Set `COMPOSE_PROFILES=` empty, `DB_HOST` and `DB_PORT`. The owner runs once as administrator:

```sql
CREATE ROLE family_vault_owner LOGIN CREATEDB;
\password family_vault_owner
CREATE ROLE iprfamily_vault LOGIN;
\password iprfamily_vault
CREATE DATABASE pdb OWNER family_vault_owner;
REVOKE ALL ON DATABASE pdb FROM PUBLIC;
GRANT CONNECT ON DATABASE pdb TO iprfamily_vault;
```

The passwords are `POSTGRES_PASSWORD` (owner) and `DB_PASSWORD` (app) from the settings file. On another computer: `DB_SSL=true`, not rehearsed.

## Nginx and Cloudflare Tunnel

- `nginx.example` in this folder goes to `/etc/nginx/conf.d/family-vault.conf`. Change the lines marked `CHANGE`, run `sudo nginx -t`, then reload. It passes on exactly one address, so `TRUST_PROXY_HOPS=1`, with or without the tunnel. Do not add security headers or `proxy_cache`.
- Tunnel: public hostname to `https://localhost:443` with the Origin Server Name set to the address. Bypass the cache for this hostname; turn off Rocket Loader and Email Obfuscation.
- Cloudflare can technically read the traffic, and its free plan allows 100 MB per upload. A VPN such as WireGuard or Tailscale avoids both.
- Check afterwards: Accounts, Activity shows the real address of the visitor, not `127.0.0.1`.

## New version: CI and CD

- `.github/workflows/ci.yml` checks every pull request to `main`, and `main` again after merging. It starts the app with an empty database and uses it.
- `.github/workflows/cd.yml` starts after a successful CI on `main`. It stores the image in GHCR as `latest` and with the number of the commit. With the variable `DEPLOY_ENABLED=true` it connects through Tailscale to the Ansible server and runs `/playbooks/playbook-family-vault-app.yaml`. The needed secrets are listed at the top of the file. Example of the playbook: `playbook.example.yaml` in this folder.
- The logs on GitHub are public. The output of Ansible stays in `~/family-vault-deploy.log` on the Ansible server.
- Changes of tables are never part of CD. The owner runs `bash apps/scripts/apply-sql.sh <file>` on the server before merging a version that needs one.
- The playbook does not update the files in `/opt/family-vault/app`. After a change of `docker-compose.prod.yml` or `apps/scripts/`: `git pull` there.
- To go back: run the playbook with `-e app_version=<number of an older commit>`.
- Actions are pinned to the number of a commit. When raising one, change the number and the version behind it.

## Changing the files

- A new setting goes in `apps/scripts/settings.example`, `settings.server.example`, and `docker-compose.prod.yml`, where they are listed one by one. `docker-compose.yml` passes all of them on. The app must never receive `POSTGRES_PASSWORD`.
- Rehearse in a copy in the scratch folder with another `COMPOSE_PROJECT_NAME`, ports and folders. Remove everything afterwards.
