# Authentication

Code: `apps/backend/src/modules/auth/`. Tables: patch `0002_authentication`.

## Accounts

There is no public sign-up. The first account is created on the server; others join by [invitation](user-management.md).

```bash
npm run user:create
npm run user:recover                    # new password without email
npm run user:recover -- --disable-mfa   # also for a lost phone
```

In the container: `docker compose exec app node dist/apps/backend/src/cli/user.js create`.

Passwords need 12 to 128 characters, at least 5 different ones, and must not contain the name part of the email.

## Sessions

- End after 30 minutes without activity (`SESSION_IDLE_MINUTES`) and always after 12 hours (`SESSION_MAX_HOURS`).
- End at once when the account is deactivated.
- An hourly job removes expired sessions and reset links, and login attempts older than 90 days.

## Guessing limits

Per 15 minutes: 5 failures for one account from one address, 20 for one account, 30 from one address. Two-step codes and password confirmations count too.

## Email

`MAIL_DRIVER` decides how reset links are delivered:

- `outbox`: writes each message to a file in `outbox/`. Development only.
- `smtp`: sends through `SMTP_HOST`. Encryption is required unless the mail server is on the same machine.
- `none`: no email. Use `npm run user:recover`.

Links work once, for 30 minutes, at most 3 per account per hour.

## Two-step login

Works with any TOTP app. Secrets are encrypted with `APP_ENCRYPTION_KEY`. Keep a copy of that key outside the server: without it, everyone using two-step login needs a recovery code or `user:recover -- --disable-mfa`.
