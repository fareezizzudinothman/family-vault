# Vehicles API

Paths start with `/api/vehicles`. All need vehicles.view; changes also need vehicles.manage. Vehicles of other families answer `404`.

- `GET /`: `{ vehicles }`. Sold ones are included with `archived: true`.
- `POST /`: `201 { id }`
- `GET /:id`: `{ vehicle }` with `owner`, `policy`, `documents` and `records` (`maintenance`, `tax`, `workshops`)
- `PUT /:id`: all fields plus `version`. `204`
- `POST /:id/sold`, `/restore`: `204`
- `POST /:id/<kind>`: `201 { id }`
- `PUT /:id/<kind>/:recordId`: all fields plus `version`. `204`
- `DELETE /:id/<kind>/:recordId`: `204`

Vehicle fields; required ones are marked `*`: `registrationNumber*`, `type*` (car, motorcycle, van, truck, bicycle, other), `brand*`, `model`, `year`, `colour`, `chassisNumber`, `engineNumber`, `ownerId`, `policyId`, `documentIds`, `purchasedOn`, `purchasePrice`, `currentValue`, `mileage`, `nextServiceOn`, `nextServiceMileage`, `loanLender`, `loanReference`, `loanAmount`, `loanMonthly`, `loanStartsOn`, `loanEndsOn`, `notes`.

Calculated: `currentMileage`, `roadTaxExpiresOn`, `serviceDueOn`, `serviceDueMileage`, `mileageReached`, `yearCost`.

Kinds:

- `maintenance`: `kind*` (service, repair, tyres, inspection, other), `title*`, `doneOn*`, `mileage`, `cost`, `workshop`, `nextOn`, `nextMileage` (both only for a service), `note`
- `tax`: `expiresOn*`, `paidOn`, `amount`, `reference`, `note`
- `workshops`: `name*`, `phone`, `address`, `note`

Error codes: `VALIDATION_FAILED` (400), `CHANGED_MEANWHILE` (409). A plate that is taken, or a person, policy or document that cannot be used, answers 409 with the field name.
