# Finances API

All need finances.view; changes also need finances.manage. Things of other families answer `404`.

- `GET /api/finances`: `{ assets, liabilities, monthly, totals, missing, former }`
  - The three lists have `{ source, id, name, kind, amount, estimated }`, largest first. `source` is saving, loan, commitment, property, asset, vehicle or policy. `amount` is empty when it is not known.
  - `totals`: `{ assets, liabilities, netWorth, monthly }`
  - `missing`: which of property, vehicles and insurance were left out, because this person may not see them. `former`: how many savings, loans and commitments are archived.

`/api/finances/savings`, `/loans` and `/commitments` have the same routes as [properties](property.md), without photos.

Required fields are marked `*`.

- Savings: `name*`, `kind*` (savings, fixed_deposit, investment, retirement, gold, cash, other), `institution`, `lastDigits` (exactly 4), `ownerId`, `grams`, `paidIn`, `maturesOn`, `notes`, `documentIds`. Calculated: `value`, and `valuedOn`, which is empty when the value is what was paid in.
- Loan: `name*`, `kind*` (personal, education, housing, vehicle, other), `lender`, `reference`, `borrowerId`, `amount`, `monthly`, `interestRate` (percent a year), `startsOn`, `endsOn`, `notes`, `documentIds`. Calculated: `outstanding`, `estimated`, `balanceOn`, `paid`, `monthlyNow`.
- Commitment: `name*`, `kind*` (household, school, childcare, support, phone, transport, savings, donation, other), `amount*`, `frequency*` (monthly, quarterly, half_yearly, yearly), `payee`, `payerId`, `nextOn`, `endsOn`, `notes`, `documentIds`. Calculated: `dueOn`, `ended`, `monthlyNow`.

Records:

- `savings/:id/balances`: `notedOn*`, `amount*`, `note`
- `loans/:id/payments`: `paidOn*`, `amount*`, `balanceAfter`, `note`
- `commitments/:id/payments`: `paidOn*`, `amount*`, `nextOn`, `note`. The `nextOn` of the newest payment replaces the one of the commitment, also when it is empty.

Error codes: `VALIDATION_FAILED` (400), `CHANGED_MEANWHILE` (409). A person or document that cannot be used answers 409 with the field name.
