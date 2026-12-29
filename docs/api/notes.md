# Notes API

All need notes.view; changes also need notes.manage. Private notes of others and notes of other families answer `404`.

`/api/notes` has the same routes as [properties](property.md), without records. "Archive" moves to the trash. Also:

- `PUT /:id/pinned`: `{ pinned }`, for everyone. `204`
- `PUT /:id/favourite`: `{ favourite }`, only for this person; needs only notes.view. `204`
- `DELETE /:id`: for good, only from the trash. Notes of others need notes.delete. `204`

Note: `name*`, `category*` (general, household, shopping, school, travel, recipe, idea, other), `visibility*` (family, private), `body` (at most 20,000 characters, see [Notes](../modules/notes.md)), `tags`, `memberIds`, `documentIds`. Read only: `pinned`, `favourite`, `people`, `createdBy`, `author`, `updatedAt`.

Error codes: `VALIDATION_FAILED` (400), `NOT_ALLOWED` (403), `CHANGED_MEANWHILE` (409), `NOT_IN_TRASH` (409), `CONFLICT` (409: someone else's note made private, or a person who was not found).
