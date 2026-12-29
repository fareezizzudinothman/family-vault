# Reminders API

Everyone who is logged in has their own reminders.

- `GET /api/reminders`: `{ reminders, hidden, settings, emailAvailable }`. A reminder has the fields of a date in the [calendar](calendar.md), with source `event` for events, and `section`, `time` and `item`. `hidden` is a number.
- `POST /api/reminders/hide`: `{ items }`, the `item` values. `204`. Unknown ones are ignored.
- `POST /api/reminders/show-all`: `204`.
- `PUT /api/reminders/settings`: `{ email, leadDays, muted }`. `204`. `email` is off, daily or weekly, `leadDays` 1 to 90, `muted` a list of birthdays, documents, children, insurance, vehicles, property, inventory, subscriptions, finances and emergency.

Error code: `VALIDATION_FAILED` (400).
