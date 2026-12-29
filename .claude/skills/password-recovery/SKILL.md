---
name: password-recovery
description: Change or debug Family Vault password change, forgotten-password links and email delivery. Use when someone forgot a password, a reset email did not arrive, or SMTP must be set up.
---

# Password recovery

Code: `requestPasswordReset`, `resetPassword`, `changePassword` in `apps/backend/src/modules/auth/auth.service.ts`; mail in `apps/backend/src/services/mail/mailer.ts`.

- Without email: the owner runs `npm run user:recover` on the server. Add `-- --disable-mfa` for a lost phone.
- In development, messages are files in `outbox/`.
- Real email: `MAIL_DRIVER=smtp`, `MAIL_FROM`, `SMTP_*` and `APP_URL` in `.env`.
- Links work once, for 30 minutes, at most 3 per account per hour. A fourth request is silently ignored.
- The response never says whether an account exists.

Tests: `npm test -- integration/auth-password.test.ts apps/tests/integration/mailer.test.ts`.
