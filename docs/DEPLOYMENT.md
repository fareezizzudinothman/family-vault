# Moving to the server

Nothing has been deployed. This is the plan for the owner, who does every step on the server by hand. All steps were rehearsed on 2026-12-30 in temporary containers on the development computer, except those marked **not rehearsed**.

Guides for the parts:

- [PostgreSQL](deployment/POSTGRESQL.md)
- [Nginx](deployment/NGINX.md)
- [Cloudflare Tunnel](deployment/CLOUDFLARE_TUNNEL.md)
- [Backup and recovery](deployment/BACKUP_AND_RECOVERY.md)

## How it fits together

```text
Phone or computer -> Cloudflare Tunnel (from outside) ─┐
                  -> home network ──────────────────────┴-> Nginx (HTTPS) -> app on 127.0.0.1:3100
                                                                            -> PostgreSQL 17
                                                                            -> storage folder
```

- `docker-compose.prod.yml` runs the app, and a PostgreSQL if wanted. The app uses the network of the server but listens only on `127.0.0.1`, so nobody reaches it without Nginx or the tunnel.
- The app needs HTTPS. Without it, nobody can log in, except on `localhost`.
- The server needs Docker with Compose, Git, and Bash. It does not need Node.js.

## Before moving

- [ ] The last phases are verified on the development computer.
- [ ] Choose: a new PostgreSQL container for the app, or the PostgreSQL that is already on the server.
- [ ] Choose: start empty, or take the current data along. The demo family should not go to the server: remove it with `npm run demo:remove` first. This also deletes anything you added to that family.
- [ ] Choose the address, such as `vault.example.com`.
- [ ] Choose a folder for backups, best on another disk than the storage folder.
- [ ] The disk of the server is encrypted, or you accept that whoever takes it can read everything.

## First installation

### 1. Code and folders

```bash
sudo mkdir -p /opt/family-vault && sudo chown "$USER" /opt/family-vault
git clone --branch <branch> https://github.com/fareezizzudinothman/family-vault.git /opt/family-vault/app
mkdir -m 750 /opt/family-vault/storage
mkdir -m 700 /opt/family-vault/backups
cd /opt/family-vault/app
```

### 2. Settings

```bash
bash apps/scripts/setup-env.sh production
id -u; id -g
nano .env
```

The script makes the passwords and the key. Check in `.env`: `APP_URL`, `APP_UID` and `APP_GID` (the two numbers above), `STORAGE_ROOT`, `BACKUP_DIR`, and `COMPOSE_PROFILES`: `database` for a new PostgreSQL, empty for the existing one.

Store a copy of `.env` in a password manager. It is not in the backups.

### 3. Database

Follow [PostgreSQL](deployment/POSTGRESQL.md) until the database exists. Then, **for an empty start**, apply all patches. The script asks for the name of the database first:

```bash
bash databases/scripts/apply-patch.sh --new
```

**To take the current data along** instead, make a full backup on the development computer with `npm run backup`, copy its folder to the server privately (USB disk or `scp`, never GitHub), and follow "Take data to a new server" in [Backup and recovery](deployment/BACKUP_AND_RECOVERY.md). The patches are part of the backup, so do not apply them again.

### 4. App

```bash
docker compose build --pull --no-cache app
docker compose up -d --wait app
curl http://127.0.0.1:3100/api/health/ready
```

The last command must answer with `"status":"up"`. If it says `setup_needed`, a patch is missing.

For an empty start, make the first login:

```bash
docker compose run --rm app node dist/apps/backend/src/cli/user.js create
```

### 5. Nginx and Cloudflare

Follow [Nginx](deployment/NGINX.md), then [Cloudflare Tunnel](deployment/CLOUDFLARE_TUNNEL.md) if the app should work outside the home.

### 6. Backups

Follow "Every night" in [Backup and recovery](deployment/BACKUP_AND_RECOVERY.md). Do this before adding real documents.

### 7. Check

- [ ] Log in from a computer and a phone at the HTTPS address.
- [ ] Add a document and a photo, open both, and delete them again.
- [ ] Accounts, Activity: the last login shows the right IP address, not `127.0.0.1`.
- [ ] From another network, `http://<server>:3100` does not answer.
- [ ] `docker compose exec app node dist/apps/backend/src/cli/verify.js` says OK.
- [ ] `bash databases/scripts/restore.sh --check` says the backup can be restored.
- [ ] Restart the server: the app comes back by itself. **Not rehearsed**
- [ ] Turn on two-step login for all administrators.
- [ ] If email is set up, "Forgot password" arrives. **Not rehearsed with a real mail server**
- [ ] Install the app on a phone. **Not rehearsed on a real phone**

After this works, move the applied patches from `patches/pending/` to `patches/applied/` in the project.

## Installing a new version

```bash
cd /opt/family-vault/app
bash databases/scripts/backup.sh
git pull
git log -1 --format=%h                    # note it, to be able to go back
bash apps/scripts/setup-env.sh production # adds new settings, changes none
nano .env                                 # APP_VERSION as in package.json
docker compose build --pull --no-cache app
bash databases/scripts/apply-patch.sh <name>   # each new patch in the changelog, one at a time
docker compose up -d --wait app
```

If the new version does not work: set `APP_VERSION` back and run `docker compose up -d --wait app`. The old image is still there. Patches so far only add things, so the old version keeps working with them. Undo a patch only if the changelog says it is needed, because that can delete data.

## Good to know

- Logs: `docker compose logs app`. They keep at most 50 MB and contain no names, contents or passwords.
- Memory: the app used about 85 MB with 30,000 photos and is limited to 1 GB (`APP_MEMORY`).
- Password forgotten and no email: `docker compose run --rm app node dist/apps/backend/src/cli/user.js recover`.
- `docker-compose.yml` is for development only.
