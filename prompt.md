# Set up Family Vault on a new device

Clone the project, open Claude Code in its folder and say: **"Follow prompt.md"**.

```bash
mkdir -p ~/projects/mysystems/projects
git clone https://github.com/fareezizzudinothman/family-vault.git ~/projects/mysystems/projects/family-vault
cd ~/projects/mysystems/projects/family-vault
```

This file contains no passwords. They are created on the new device.

---

## Instructions for Claude Code

Set up this project for local development. Read CLAUDE.md, README.md and docs/PROJECT_STATUS.md first. Do not start a new phase.

**Rules for sensitive data**

- Never show, repeat, log or commit a value from `.env`. To check it, list only the names of settings that are empty.
- Do not ask the owner to type a password in the chat. Commands that ask for one are run by the owner in a separate terminal.
- Never overwrite an existing `.env`, database or `storage/` folder. If one exists, stop and ask.
- The GitHub repository may be public. Commit no real family data. Push only when the owner asks.

**Steps**

1. Check for Node.js 24 or newer, Docker with Compose, OpenSSL and Git. If something is missing, say what to install.
2. Check out the newest phase branch: the current phase is in CLAUDE.md.
3. Keep the owner's email out of commits. Use the private address from GitHub, Settings, Emails, for this repository only: `git config user.email "<ID+name>@users.noreply.github.com"`. `git log -1 --format=%ae` shows the one used so far.
4. Run `npm ci`, then `npm run setup:env`. This creates `.env` with new random passwords and a new encryption key.
5. Run `chmod 600 .env`, and confirm with `git check-ignore .env` that Git ignores it.
6. Ask the owner: start fresh, or bring data from the old device? Recommend starting fresh unless real family data was entered there.
   - **Fresh:** continue with step 7.
   - **Bring data:** read the section below before starting the database.
7. Run `npm run db:up`. Then create the tables: `echo pdb | npm run db:apply -- --new`. It refuses a database that already has tables.
8. Run `npx playwright install --with-deps chromium`. It may need the owner's sudo password; then the owner runs it.
9. Run `npm test` and `npm run test:e2e`. CLAUDE.md says how many tests should pass. Report failures; do not hide them.
10. Start the app: `docker compose --profile app up -d --build --wait app`.
11. Ask the owner to run `npm run user:create` in a separate terminal, to make their own login.
12. Run `npm run demo:add` for made-up data, and give the owner the demo login it prints.
13. Report what works, and that the app is at http://localhost:3100. Then wait.

**Bringing data from the old device**

The owner copies these privately, for example with an encrypted USB stick, and never through GitHub, email or chat:

- `.env`. It must be the old one: it holds the key that two-step login needs. Put it in place before step 4, which then keeps its values.
- The newest folder `family_vault_full_…` from `databases/backups/`, made with `npm run backup` on the old device. It holds the database and all files.

Build the app first (`docker compose --profile app build app`), then restore: `npm run restore -- <backup folder> pdb_restored storage-restored`. It checks everything and says which two settings in `.env` switch to it. Do not apply patches to it. Ask the owner before switching, and before deleting anything.

**Email (optional)**

Without SMTP settings, messages are saved as files in `outbox/`. For real email, the owner fills in the `SMTP_` settings in `.env` with an editor and sets `MAIL_DRIVER` as described in `docs/modules/authentication.md`.
