# Calendar API

All need calendar.view; changes also need calendar.manage. Events of other families, private events of others, and medical ones without calendar.medical answer `404`.

- `GET /api/calendar?from=&to=`: at most 400 days. `{ events, dates }`
  - `events`: every time an event takes place: `{ id, name, kind, private, startsOn, endsOn, startTime, endTime, place, remindDays, repeats, years }`. `years` counts anniversaries.
  - `dates`: `{ source, id, title, detail, date }` from pages this person may see. `source` is birthday, identity, document, vaccination, fee, insurance, road_tax, service, bill, rent, lease, warranty, subscription, commitment, maturity or emergency, and `id` what to open. `detail` is the new age, or the kind of ID or bill.

`/api/calendar/events` has the same routes as [properties](property.md), without photos and records. "Archive" cancels.

Event: `name*`, `kind*` (family, school, medical, anniversary, vacation, other), `visibility*` (family, private), `startsOn*`, `startTime` (HH:MM), `endsOn`, `endTime`, `repeat*` (none, daily, weekly, fortnightly, monthly, yearly), `repeatUntil`, `remindDays` (0 to 60, empty for none), `place`, `notes`, `memberIds`, `documentIds`. Read only: `people`, `createdBy`.

Error codes: `VALIDATION_FAILED` (400), `CHANGED_MEANWHILE` (409), `CONFLICT` (409: someone else's event made private, or a person who was not found).
