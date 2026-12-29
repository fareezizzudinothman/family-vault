-- Patch:        0014_calendar_reminders
-- Purpose:      Family events, also repeating ones, and what each person chose for their
--               reminders.
-- Affects:      creates tables calendar_events, calendar_event_members,
--               calendar_event_documents, reminder_settings, hidden_reminders.
--               Changes no existing table.
-- Depends on:   0003_user_management (users), 0004_family_members (family_members),
--               0005_documents (documents)
-- Rollback:     databases/patches/rollback/0014_calendar_reminders.sql
-- Run manually. The application never runs this file.

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE calendar_events (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL REFERENCES families (id),
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
  kind          text        NOT NULL CHECK (kind IN ('family', 'school', 'medical', 'anniversary', 'vacation', 'other')),
  visibility    text        NOT NULL CHECK (visibility IN ('family', 'private')),
  starts_on     date        NOT NULL,
  start_time    time,
  ends_on       date,
  end_time      time,
  repeat        text        NOT NULL CHECK (repeat IN ('none', 'daily', 'weekly', 'fortnightly', 'monthly', 'yearly')),
  repeat_until  date,
  remind_days   smallint    CHECK (remind_days BETWEEN 0 AND 60),
  place         text        CHECK (length(place) <= 300),
  notes         text        CHECK (length(notes) <= 2000),
  created_by    uuid        REFERENCES users (id) ON DELETE SET NULL,
  version       integer     NOT NULL DEFAULT 1,
  archived_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, family_id),
  CHECK (ends_on >= starts_on),
  CHECK (repeat_until >= starts_on),
  CHECK (end_time IS NULL OR start_time IS NOT NULL)
);
COMMENT ON TABLE calendar_events IS 'Dates and times are those where the family lives. Birthdays, expiry dates and the like are not copied here: they are read from their own tables.';
COMMENT ON COLUMN calendar_events.visibility IS 'private: only for created_by. Medical events also need the calendar.medical permission.';
COMMENT ON COLUMN calendar_events.archived_at IS 'When the event was cancelled.';
CREATE INDEX calendar_events_family_idx ON calendar_events (family_id, starts_on);
CREATE TRIGGER calendar_events_set_updated_at BEFORE UPDATE ON calendar_events
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE calendar_event_members (
  event_id  uuid NOT NULL,
  member_id uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (event_id, member_id),
  FOREIGN KEY (event_id, family_id) REFERENCES calendar_events (id, family_id),
  CONSTRAINT calendar_event_members_member_fkey FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id)
);
CREATE INDEX calendar_event_members_member_idx ON calendar_event_members (member_id);

CREATE TABLE calendar_event_documents (
  calendar_event_id uuid NOT NULL,
  document_id       uuid NOT NULL,
  family_id         uuid NOT NULL,
  PRIMARY KEY (calendar_event_id, document_id),
  FOREIGN KEY (calendar_event_id, family_id) REFERENCES calendar_events (id, family_id),
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX calendar_event_documents_document_idx ON calendar_event_documents (document_id);

CREATE TABLE reminder_settings (
  user_id         uuid     PRIMARY KEY,
  family_id       uuid     NOT NULL,
  email           text     NOT NULL CHECK (email IN ('off', 'daily', 'weekly')),
  lead_days       smallint NOT NULL CHECK (lead_days BETWEEN 1 AND 90),
  muted           text[]   NOT NULL DEFAULT '{}',
  last_emailed_on date,
  emailed         text[]   NOT NULL DEFAULT '{}',
  FOREIGN KEY (user_id, family_id) REFERENCES users (id, family_id) ON DELETE CASCADE
);
COMMENT ON COLUMN reminder_settings.emailed IS 'What the last email counted, as in hidden_reminders.item. A daily email is only sent when something is new.';

CREATE TABLE hidden_reminders (
  user_id   uuid NOT NULL,
  family_id uuid NOT NULL,
  item      text NOT NULL CHECK (item ~ '^[0-9a-f]{64}$'),
  PRIMARY KEY (user_id, item),
  FOREIGN KEY (user_id, family_id) REFERENCES users (id, family_id) ON DELETE CASCADE
);
COMMENT ON COLUMN hidden_reminders.item IS 'A hash of what the reminder is about and its date, so nothing private is copied and a new date reminds again.';

GRANT SELECT, INSERT, UPDATE ON calendar_events TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE
  ON calendar_event_members, calendar_event_documents, hidden_reminders TO iprfamily_vault;
GRANT SELECT, INSERT, UPDATE ON reminder_settings TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0014_calendar_reminders', 'Calendar events and reminders');

COMMIT;
