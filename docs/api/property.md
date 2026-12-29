# Property and assets API

`/api/properties` and `/api/assets` have the same routes. All need property.view; changes also need property.manage. Things of other families answer `404`.

- `GET /`: `{ items }` with `coverId`, one photo this person may see. Former ones have `archived: true`.
- `POST /`: `201 { id }`
- `GET /:id`: `{ item }` with `documents`, `photos` (ids in the gallery) and `records`
- `PUT /:id`: all fields plus `version`. `204`
- `PUT /:id/photos`: `{ mediaIds }`, the photos this person wants linked. Photos they cannot see stay linked. `204`
- `POST /:id/archive`, `/restore`: `204`
- `POST /:id/<kind>`: `201 { id }`
- `PUT /:id/<kind>/:recordId`: all fields plus `version`. `204`
- `DELETE /:id/<kind>/:recordId`: `204`

Required fields are marked `*`.

- Property: `name*`, `type*` (house, apartment, land, commercial, other), `usage*` (home, rented_out, rented, empty, other), `address`, `size`, `titleNumber`, `tenure` (freehold, leasehold), `leaseEndsOn`, `purchasedOn`, `purchasePrice`, `policyId`, `rentMonthly`, `rentContact`, `rentPhone`, `rentStartsOn`, `rentEndsOn`, `loanLender`, `loanReference`, `loanAmount`, `loanMonthly`, `loanStartsOn`, `loanEndsOn`, `notes`, `owners` (`[{ memberId, share }]`, share in percent or empty, at most 100 together), `documentIds`
- Asset, shown as a thing in the inventory: `name*`, `category*` (jewellery, electronics, appliance, furniture, collectible, equipment, other), `brand`, `model`, `serialNumber`, `condition` (new, good, worn, broken), `ownerId`, `propertyId`, `place`, `purchasedOn`, `purchasePrice`, `seller`, `warrantyUntil`, `warrantyContact`, `notes`, `documentIds`

Calculated: `value`, and `valuedOn`, which is empty when the value is the price paid.

Kinds:

- `valuations` (both): `valuedOn*`, `amount*`, `source`, `note`
- `maintenance` (both): `title*`, `doneOn*`, `cost`, `contractor`, `phone`, `note`
- `utilities` (properties): `kind*` (electricity, water, gas, internet, sewerage, management, assessment, quit_rent, other), `frequency*` (monthly, quarterly, half_yearly, yearly), `provider`, `accountNumber`, `amount`, `dueOn`, `note`

Error codes: `VALIDATION_FAILED` (400), `CHANGED_MEANWHILE` (409). A person, policy, property, document or photo that cannot be used answers 409 with the field name.
