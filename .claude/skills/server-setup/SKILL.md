---
name: server-setup
description: Explain or change how Family Vault runs on the owner's server, including docker-compose.prod.yml, its settings, PostgreSQL, Nginx, Cloudflare Tunnel and updates. Use when the owner asks how to move or update the app, or when a setting, port or service for the server changes.
---

# Server setup

Claude Code never connects to the server, deploys, or changes its Nginx or PostgreSQL. Only prepare files and explain; the owner does the steps. The server needs Docker with Compose, Git and Bash, not Node.js.

## First installation

The deployment does it: `ansible/playbooks/playbook-family-vault-deploy.yaml` installs Docker if it is missing, makes the folders in `/opt/family-vault`, `database.conf` with random passwords and `docker-compose.prod.yml`, and starts the app. Existing ones of these two files are never changed. The first run ends with a message that the tables are missing. Then the owner, once on the web server:

```bash
cd /opt/family-vault/app
export COMPOSE_ENV_FILES=databases/connection/database.conf   # in every new terminal
bash apps/scripts/apply-sql.sh --new       # all tables
curl http://127.0.0.1:3100/api/health/ready
docker compose run --rm app node dist/apps/backend/src/cli/user.js create
```

Afterwards run the failed job again on GitHub.

- The owner keeps a copy of `database.conf` in a password manager. It is not in the backups.
- To take data along: leave out the line for the tables and the first login, copy a full backup privately, set `APP_ENCRYPTION_KEY` to the old value, pull the image, then `bash apps/scripts/restore.sh <backup> pdb /opt/family-vault/storage`.
- The app needs HTTPS. Without it nobody can log in, except on `localhost`.
- Set up the nightly backup: skill `database-backup`.

## Existing PostgreSQL 17

Before the first deployment, set `database_profile: ''`, `db_host` and `db_port` in `group_vars/webserver.yml` of the inventory. The playbook makes the file, then stops until the real passwords are in it. The owner runs once as administrator:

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
- `.github/workflows/cd.yml` starts after a successful CI on `main`. It stores the image in GHCR as `latest` and with the number of the commit. With the variable `DEPLOY_ENABLED=true` it connects through Tailscale to the Ansible server, downloads `ansible/` and `apps/scripts/` of the tested commit to `/opt/family-vault-deploy`, and runs the playbook. The needed secrets and the preparation are listed at the top of the file.
- `geerlingguy.docker` only installs Docker, and never on a server that already has it, because it replaces packages and could stop other containers. `community.docker` starts the app.
- The repository is public: no server names, addresses or passwords in `ansible/`. They belong in the inventory on the Ansible server.
- The logs on GitHub are public. The output of Ansible stays in `~/family-vault-deploy.log` on the Ansible server.
- Changes of tables are never part of CD. The owner runs `bash apps/scripts/apply-sql.sh <file>` on the server before merging a version that needs one.
- The playbook updates `apps/scripts/` on the web server, but not an existing `docker-compose.prod.yml` or `database.conf`. After a change of those: change them by hand, or delete the Compose file so that the next deployment makes it again.
- The playbook makes no backup before an update. The nightly backup is the way back.
- To go back: on the Ansible server, in `/opt/family-vault-deploy/ansible/playbooks`, run the playbook with `-e app_version=<number of an older commit>`.
- Actions are pinned to the number of a commit. When raising one, change the number and the version behind it.

## Changing the files

- A new setting goes in `apps/scripts/settings.example`, `settings.server.example`, and `docker-compose.prod.yml`, where they are listed one by one. `docker-compose.yml` passes all of them on. The app must never receive `POSTGRES_PASSWORD`.
- Rehearse in a copy in the scratch folder with another `COMPOSE_PROJECT_NAME`, ports and folders. Remove everything afterwards.
