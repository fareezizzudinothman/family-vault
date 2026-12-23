# Users, invitations and activity API

Every route needs a login. The permission is in brackets. IDs from another family give `404`.

## Users

- `GET /api/users` [users.view]: `{ users, assignableRoles, permissions }`
- `GET /api/users/:id` [users.view]: `{ user }`
- `PATCH /api/users/:id` [users.manage] `{ displayName?, role?, isActive? }`: `{ user }`. A new role removes individual exceptions.
- `PUT /api/users/:id/permissions` [users.permissions] `{ permissions: { "users.view": true | false | null } }`: `{ user }`. `null` returns to the role's default.
- `POST /api/users/:id/logout` [users.manage]: `204`
- `POST /api/users/:id/password-reset` [users.manage]: `202`
- `PATCH /api/family` [family.manage] `{ name }`: `204`

## Invitations

- `GET /api/invitations` [users.manage]: open invitations
- `POST /api/invitations` [users.manage] `{ email, role }`: `201 { link, emailed }`. The link is shown only here.
- `DELETE /api/invitations/:id` [users.manage]: `204`
- `POST /api/invitations/lookup` (no login) `{ token }`: `{ email, familyName }`
- `POST /api/invitations/accept` (no login) `{ token, displayName, password }`: `201`

## Activity

- `GET /api/audit?before=&category=` [audit.view]: `{ entries, next }`, 50 at a time. Pass `next` as `before` for older entries.

## Own devices

- `GET /api/auth/sessions`: `{ sessions }`
- `DELETE /api/auth/sessions/:id`: `204`

## Error codes

`NOT_ALLOWED`, `ROLE_TOO_HIGH`, `NOT_YOURS` (403), `OWN_ACCOUNT`, `LAST_ADMIN`, `ALWAYS_ALLOWED`, `EMAIL_IN_USE` (409), `INVALID_INVITATION` (400).
