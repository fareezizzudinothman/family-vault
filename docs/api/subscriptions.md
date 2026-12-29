# Subscriptions API

All need subscriptions.view; changes also need subscriptions.manage. `/api/subscriptions` has the same routes as [properties](property.md), without photos and records.

Subscription: `name*`, `kind*` (streaming, music, software, storage, news, games, membership, other), `amount*`, `frequency*` (monthly, quarterly, half_yearly, yearly), `provider`, `payerId`, `startedOn`, `renewsOn`, `endsOn`, `notes`, `documentIds`.

Calculated: `nextOn`, the next renewal, `ended`, and `monthlyNow`, the cost in a month.

Error codes: `VALIDATION_FAILED` (400), `CHANGED_MEANWHILE` (409), `CONFLICT` (409: the person was not found).
