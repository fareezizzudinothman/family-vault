# Family members API

Paths start with `/api/members`. The permission is in brackets.

- `GET /?archived=true` [members.view]: `{ members }`
- `GET /tree` [members.view]: `{ members, links, problems }` for the family tree
- `GET /:id` [members.view]: `{ member }` with contacts, relatives and timeline. `identifications` is included only with members.identity.
- `POST /` [members.manage]: `201 { id }`
- `PUT /:id` [members.manage]: all details plus `version`. `204`
- `PUT /:id/phones`, `/addresses`, `/emergencyContacts` [members.manage] `{ version, items }`: replaces the list. `204`
- `PUT /:id/identifications` [members.view and members.identity] `{ version, items }`: `204`
- `POST /:id/archive`, `/restore` [members.manage]: `204`
- `GET /:id/photo` [members.view]: WebP image
- `PUT /:id/photo` [members.manage]: the image as the request body, JPEG, PNG or WebP, up to 15 MB. `204`
- `DELETE /:id/photo` [members.manage]: `204`
- `POST /:id/relationships` [members.manage] `{ type: parent | child | spouse, relatedId }`: `201`
- `DELETE /:id/relationships/:relationshipId` [members.manage]: `204`
- `POST /:id/events` [members.manage] `{ happenedOn, title, description }`: `201`
- `DELETE /:id/events/:eventId` [members.manage]: `204`

Details: `fullName` (required), `nickname`, `dateOfBirth`, `dateOfDeath`, `gender`, `nationality`, `birthplace`, `occupation`, `email`, `bloodGroup`, `notes`, `userId`. Dates are `YYYY-MM-DD`.

Error codes: `CONFLICT`, `CHANGED_MEANWHILE`, `INVALID_RELATIONSHIP` (409), `INVALID_PHOTO` (400, 415).
