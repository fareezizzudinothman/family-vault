# Contacts API

All need contacts.view; changes also need contacts.manage. Contacts of other families answer `404`.

`/api/contacts` has the same routes as [properties](property.md), without photos and records, and:

- `GET /elsewhere`: `{ contacts }`, those entered on other pages: `{ source, sourceId, kind, name, organisation, phone, email }`. `source` is policy, vehicle, health or school, and `sourceId` the policy, vehicle or child. Only from pages this person may see.
- `PUT /:id/favourite`: `{ favourite }`. `204`. Does not change `version`.

Contact: `name*`, `kind*` (relative, friend, emergency, doctor, hospital, school, teacher, insurance_agent, bank, lawyer, property_agent, workshop, service, other), `organisation`, `phone`, `otherPhone`, `whatsapp` (starts with +), `email`, `address`, `notes`, `documentIds`. Read only: `favourite`.

Error codes: `VALIDATION_FAILED` (400), `CHANGED_MEANWHILE` (409).
