# Authentication API

All paths start with `/api/auth`. Requests and responses are JSON. The session is an HttpOnly cookie, so scripts never see it.

## Without login

- `GET /session`: `{ user }`, or `{ user: null }` when logged out.
- `POST /login` `{ email, password }`: `{ mfaRequired: false, user }`, or `{ mfaRequired: true }` when a code is needed.
- `POST /login/mfa` `{ code }`: `{ user }`. Takes an app code or a recovery code, within 5 minutes of the password step.
- `POST /logout`: `204`.
- `POST /password/forgot` `{ email }`: always `202`, whether or not the account exists.
- `POST /password/reset` `{ token, password }`: `204`. Logs out every device.

## With login (otherwise `401 NOT_LOGGED_IN`)

- `POST /password/change` `{ currentPassword, newPassword }`: `204`. Logs out the other devices.
- `POST /mfa/setup` `{ password }`: `{ secret, uri }`. Two-step login is not on yet.
- `POST /mfa/confirm` `{ code }`: `{ recoveryCodes }`. Turns it on. The codes are shown once.
- `POST /mfa/disable` `{ password }`: `204`.

`user` is `{ id, email, displayName, mfaEnabled }`.

## Error codes

`VALIDATION_FAILED`, `WEAK_PASSWORD`, `WRONG_PASSWORD`, `INVALID_RESET_LINK` (400), `INVALID_LOGIN`, `INVALID_CODE`, `LOGIN_EXPIRED` (401), `CROSS_SITE` (403), `MFA_ALREADY_ON` (409), `TOO_MANY_ATTEMPTS`, `RATE_LIMITED` (429). Some include `fields`, with a message per form field.
