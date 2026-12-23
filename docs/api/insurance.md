# Insurance API

Paths start with `/api/insurance`. All need insurance.view; changes also need insurance.manage. Policies of other families answer `404`.

- `GET /`: `{ policies, totals: { active, coverage, yearlyPremium, categories, people } }`. Ended policies are included with `archived: true`.
- `POST /`: `201 { id }`
- `GET /:id`: `{ policy }` with `holder`, `insured`, `documents` and `records` (`claims`, `payments`)
- `PUT /:id`: all fields plus `version`. `204`
- `POST /:id/end`, `/restore`: `204`
- `POST /:id/<kind>`: `201 { id }`
- `PUT /:id/<kind>/:recordId`: all fields plus `version`. `204`
- `DELETE /:id/<kind>/:recordId`: `204`

Policy fields; required ones are marked `*`: `category*` (life, medical, critical_illness, accident, education, vehicle, home, travel, other), `provider*`, `plan`, `policyNumber`, `holderId`, `insuredIds`, `documentIds`, `coverageAmount`, `premiumAmount`, `frequency` (monthly, quarterly, half_yearly, yearly, single), `startsOn`, `expiresOn`, `renewsOn`, `agentName`, `agentPhone`, `agentEmail`, `notes`.

Kinds:

- `claims`: `title*`, `status*`, `claimedOn*`, `amount`, `paidAmount`, `reference`, `note`
- `payments`: `paidOn*`, `amount*`, `note`

Error codes: `VALIDATION_FAILED` (400), `CHANGED_MEANWHILE` (409). A person or document that cannot be used answers 409 with the field name.
