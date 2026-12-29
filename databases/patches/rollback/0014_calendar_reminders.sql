-- Rollback for: 0014_calendar_reminders
-- DELETES ALL CALENDAR EVENTS, AND WHAT EVERYONE CHOSE FOR THEIR REMINDERS. Birthdays,
--               expiry dates, family members and linked documents stay. Back up first.
-- Fails safely: if a later patch refers to these tables, PostgreSQL refuses and the
--               whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE hidden_reminders, reminder_settings, calendar_event_documents,
  calendar_event_members, calendar_events;
DELETE FROM schema_patches WHERE patch_name = '0014_calendar_reminders';

COMMIT;
