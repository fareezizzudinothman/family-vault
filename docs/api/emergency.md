# Emergency API

All need emergency.view; changes also need emergency.manage. Profiles of other families answer `404`.

`/api/emergency` has the same routes as [properties](property.md), without photos, except:

- `GET /`: `{ people }`, all living family members with or without a profile: `{ memberId, name, dateOfBirth, hasPhoto, id, archived, checkedOn, checkAgainOn }`. `id` is empty without a profile. Contains nothing about health.
- `GET /:id`: `{ item }`. Written in the activity log as `emergency_profiles.viewed`, once per person and 10 minutes. Added to the fields below:
  - `name`, `dateOfBirth`, `bloodGroup`, `contacts` (`[{ name, relationship, phone }]`) of the family member
  - `child`: `{ allergies, medications, doctors }` from Children, or empty
  - `insurance`: active medical, critical illness and accident policies of this person
  - `missing`: which of children and insurance this person may not see

Profile: `memberId*`, `checkedOn*`, `hospital`, `hospitalPhone`, `doctor`, `doctorPhone`, `cardProvider`, `cardNumber`, `instructions`, `documentIds`. One per person, and `memberId` cannot be changed later: both answer 409.

Records:

- `allergies`: `allergen*`, `severity` (mild, moderate, severe), `reaction`, `note`. The most serious first.
- `conditions`: `name*`, `since`, `note`
- `medications`: `name*`, `dosage`, `note`

Error codes: `VALIDATION_FAILED` (400), `CHANGED_MEANWHILE` (409), `CONFLICT` (409).
