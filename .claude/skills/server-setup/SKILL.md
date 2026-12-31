---
name: server-setup
description: Explain or change how Family Vault runs on the owner's server, including the Ansible playbook, compose.yaml, db.env, the shared PostgreSQL, Nginx, Cloudflare Tunnel and updates. Use when the owner asks how to move or update the app, or when a setting or service for the server changes.
---

# Server setup

Claude Code never connects to the server, deploys, or changes its Nginx or PostgreSQL. Only prepare files and explain; the owner does the steps.

The server follows the owner's homelab: everything in `/opt/webstack`, one folder per project, with one shared PostgreSQL (`postgres-db`), Nginx (`nginx-proxy`) and Cloudflare Tunnel, made by the playbooks of the separate project `ansible-homelab`. Docker networks: `proxy_network` and `database_network`.

`ansible/playbooks/playbook-family-vault-deploy.yaml` makes `/opt/webstack/projects/family-vault/` (list of files at its top) and `family-vault.conf` in the shared Nginx. It follows the form of the project expenses-trackers. An existing `db.env` or Nginx file is never changed; in an existing `compose.yaml` only the line `image` is. Sources: `ansible/playbooks/files/` and `templates/`.

## First installation

1. Ansible server: `sudo install -d -o ubuntu -g ubuntu /opt/family-vault-deploy`
2. GitHub: the secrets at the top of `cd.yml`, then the variable `DEPLOY_ENABLED=true`.
3. Cloudflare: public hostname of the tunnel to `http://nginx-proxy:80`.
4. Start the deployment. The first one ends with "the app is not ready", because the database is missing.
5. Web server, once:

```bash
cd /opt/webstack/projects/family-vault/deployment
sudo bash database/scripts/create-database.sh   # login, and the database if it does not exist
sudo bash database/scripts/apply-sql.sh --new   # all tables
sudo docker exec -it family-vault-app node dist/apps/backend/src/cli/user.js create
```

6. Run the failed job again on GitHub.

- A private image needs `sudo docker login ghcr.io` on the web server.
- The owner keeps a copy of `db.env` in a password manager. It is not in the backups.
- The app needs HTTPS, which Cloudflare gives. Without it nobody can log in.
- The app gets everything in `db.env`, so never put the administrator of PostgreSQL there. The scripts work as `postgres` inside the container `postgres-db`, without a password.
- To take data along: skip the tables and the account, copy a full backup privately, set `APP_ENCRYPTION_KEY` in `db.env` to the old value, then restore to `pdb` and a new folder with `sudo bash database/scripts/restore.sh`.
- Set up the nightly backup: skill `database-backup`.

## Shared database

`pdb` can also hold other projects, each in its own schema. Never change rights on the whole database or drop it. Backups contain only the schema `family_vault`.

## Nginx and Cloudflare Tunnel

- Nginx passes on exactly one address, so `TRUST_PROXY_HOPS=1`. The address of the visitor comes from Cloudflare. Check afterwards: Accounts, Activity shows the real address, not one starting with `172.`.
- Bypass the cache of Cloudflare for this hostname; turn off Rocket Loader and Email Obfuscation, and turn on Always Use HTTPS. Do not add security headers or `proxy_cache`.
- Cloudflare can technically read the traffic, and its free plan allows 100 MB per upload.

## New version: CI and CD

- `.github/workflows/ci.yml` checks every pull request to `main`, and `main` again after merging. It starts the app with an empty database and uses it.
- `.github/workflows/cd.yml` starts after a successful CI on `main`. It stores the image in GHCR as `latest` and `sha-<number of the commit>`. With the variable `DEPLOY_ENABLED=true` it connects through Tailscale to the Ansible server, downloads `ansible/` and `apps/scripts/` of the tested commit to `/opt/family-vault-deploy`, and runs the playbook. The needed secrets and the preparation are listed at the top of the file.
- It uses the inventory and `ansible.cfg` in `/opt/ansible-homelab`, and the vault password because `group_vars` belongs to the inventory. Docker is installed by the homelab with `geerlingguy.docker`.
- The repository is public: no server names, addresses or passwords in `ansible/`. They belong in the homelab or in the secrets.
- The logs on GitHub are public. The output of Ansible stays in `~/family-vault-deploy.log` on the Ansible server.
- Changes of tables are never part of CD. The owner runs `sudo bash database/scripts/apply-sql.sh <file>` on the server before merging a version that needs one.
- The playbook copies the needed files of `apps/scripts/` to `deployment/database/scripts/` every time, but not the other files. After a change of those: change them by hand, or delete `compose.yaml` or the Nginx file so that the next deployment makes it again. Never delete `db.env`: a new password would not match the database.
- The playbook makes no backup before an update. The nightly backup is the way back.
- To go back: on the Ansible server, in `/opt/family-vault-deploy/ansible/playbooks`, run the playbook as in `cd.yml`, with `-e app_version=sha-<number of an older commit>`.
- Actions are pinned to the number of a commit. When raising one, change the number and the version behind it.

## Changing the files

- A new setting goes in `apps/scripts/settings.example` and `ansible/playbooks/templates/db.env.j2`. On the server the owner adds it by hand.
- Rehearse in a copy in the scratch folder with another `COMPOSE_PROJECT_NAME`, ports and folders. Remove everything afterwards.
