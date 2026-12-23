# Children API

Paths start with `/api/children`. All need children.view; changes also need children.manage. The `:id` is that of the family member. Children of other families answer `404`.

- `GET /`: `{ children }`. `?archived=true` for archived ones.
- `POST /` `{ memberId }`: adds a family member, or restores an archived child. `201 { id }`
- `GET /:id`: `{ child }` with birth details and `records`, by kind. Kinds the caller may not see are missing.
- `PUT /:id` `{ version, birthTime, birthPlace, birthWeightKg, birthLengthCm, birthHeadCm, birthWeeks, notes }`: `204`
- `POST /:id/archive`, `/restore`: `204`
- `POST /:id/<kind>`: `201 { id }`
- `PUT /:id/<kind>/:recordId`: all fields plus `version`. `204`
- `DELETE /:id/<kind>/:recordId`: `204`

Kinds and their fields; required ones are marked `*`. All have `note`.

- `growth`: `measuredOn*`, `heightCm`, `weightKg`, `headCm` (at least one)
- `vaccinations` (children.medical): `vaccine*`, `dose`, `dueOn`, `givenOn` (at least one date), `clinic`, `batch`
- `allergies` (children.medical): `allergen*`, `severity`, `reaction`, `noticedOn`
- `medications` (children.medical): `name*`, `dosage`, `prescribedBy`, `startedOn`, `endedOn`
- `medicalRecords` (children.medical): `kind*`, `title*`, `happenedOn*`, `place`, `doctor`
- `doctors` (children.medical): `name*`, `specialty`, `clinic`, `phone`
- `schools`: `school*`, `level`, `teacher`, `teacherPhone`, `teacherEmail`, `startedOn`, `endedOn`
- `fees` (children.manage): `description*`, `amount*`, `dueOn`, `paidOn`
- `milestones`: `kind*`, `title*`, `happenedOn*`, `mediaId`

Error codes: `VALIDATION_FAILED` (400), `CHANGED_MEANWHILE` (409).
