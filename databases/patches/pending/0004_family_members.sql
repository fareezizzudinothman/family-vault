-- Patch:        0004_family_members
-- Purpose:      Family member profiles with contact details, identification,
--               relationships, photo and timeline.
-- Affects:      creates tables family_members, member_phones, member_addresses,
--               member_emergency_contacts, member_identifications,
--               member_relationships, member_events
-- Depends on:   0003_user_management (families, users)
-- Rollback:     databases/patches/rollback/0004_family_members.sql
-- Run manually. The application never runs this file.

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE family_members (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL REFERENCES families (id),
  user_id       uuid,
  full_name     text        NOT NULL CHECK (length(btrim(full_name)) BETWEEN 1 AND 150),
  nickname      text        CHECK (length(nickname) <= 60),
  date_of_birth date,
  date_of_death date,
  gender        text        CHECK (gender IN ('male', 'female')),
  nationality   text        CHECK (length(nationality) <= 60),
  birthplace    text        CHECK (length(birthplace) <= 120),
  occupation    text        CHECK (length(occupation) <= 120),
  email         text        CHECK (length(email) <= 254),
  blood_group   text        CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  notes         text        CHECK (length(notes) <= 2000),
  photo_key     text,
  version       integer     NOT NULL DEFAULT 1,
  archived_at   timestamptz,
  created_by    uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT family_members_id_family_key UNIQUE (id, family_id),
  CONSTRAINT family_members_user_key UNIQUE (user_id),
  CONSTRAINT family_members_user_fkey FOREIGN KEY (user_id, family_id) REFERENCES users (id, family_id),
  CONSTRAINT family_members_creator_fkey FOREIGN KEY (created_by, family_id) REFERENCES users (id, family_id),
  CONSTRAINT family_members_dates_check CHECK (date_of_death >= date_of_birth)
);
COMMENT ON TABLE family_members IS 'People in the family. They do not need a login; user_id links one if they have it.';
COMMENT ON COLUMN family_members.version IS 'Increases with every edit, so two people editing at once cannot overwrite each other.';
CREATE INDEX family_members_family_idx ON family_members (family_id);
CREATE UNIQUE INDEX family_members_person_key
  ON family_members (family_id, lower(full_name), date_of_birth) WHERE archived_at IS NULL;
CREATE TRIGGER family_members_set_updated_at BEFORE UPDATE ON family_members
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE member_phones (
  id        uuid     PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid     NOT NULL,
  member_id uuid     NOT NULL,
  position  smallint NOT NULL,
  label     text     NOT NULL CHECK (length(label) BETWEEN 1 AND 40),
  number    text     NOT NULL CHECK (length(number) BETWEEN 3 AND 30),
  FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id) ON DELETE CASCADE
);
CREATE INDEX member_phones_member_idx ON member_phones (member_id);

CREATE TABLE member_addresses (
  id          uuid     PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid     NOT NULL,
  member_id   uuid     NOT NULL,
  position    smallint NOT NULL,
  label       text     NOT NULL CHECK (length(label) BETWEEN 1 AND 40),
  street      text     NOT NULL CHECK (length(street) BETWEEN 1 AND 250),
  postcode    text     CHECK (length(postcode) <= 20),
  city        text     CHECK (length(city) <= 100),
  state       text     CHECK (length(state) <= 100),
  country     text     CHECK (length(country) <= 60),
  FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id) ON DELETE CASCADE
);
CREATE INDEX member_addresses_member_idx ON member_addresses (member_id);

CREATE TABLE member_emergency_contacts (
  id           uuid     PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id    uuid     NOT NULL,
  member_id    uuid     NOT NULL,
  position     smallint NOT NULL,
  name         text     NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
  relationship text     CHECK (length(relationship) <= 60),
  phone        text     NOT NULL CHECK (length(phone) BETWEEN 3 AND 30),
  FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id) ON DELETE CASCADE
);
CREATE INDEX member_emergency_contacts_member_idx ON member_emergency_contacts (member_id);

CREATE TABLE member_identifications (
  id         uuid     PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid     NOT NULL,
  member_id  uuid     NOT NULL,
  position   smallint NOT NULL,
  type       text     NOT NULL CHECK (type IN ('national_id', 'passport', 'birth_certificate', 'driving_licence', 'other')),
  number     text     NOT NULL CHECK (length(number) BETWEEN 1 AND 60),
  country    text     CHECK (length(country) <= 60),
  expires_on date,
  FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id) ON DELETE CASCADE
);
COMMENT ON TABLE member_identifications IS 'Sensitive: the application shows it only with the members.identity permission.';
CREATE INDEX member_identifications_member_idx ON member_identifications (member_id);

CREATE TABLE member_relationships (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid        NOT NULL,
  member_id  uuid        NOT NULL,
  related_id uuid        NOT NULL,
  type       text        NOT NULL CHECK (type IN ('parent', 'spouse')),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (related_id, family_id) REFERENCES family_members (id, family_id) ON DELETE CASCADE,
  CONSTRAINT member_relationships_key UNIQUE (member_id, related_id, type),
  CONSTRAINT member_relationships_self_check CHECK (member_id <> related_id),
  -- A couple is stored once, in a fixed order.
  CONSTRAINT member_relationships_order_check CHECK (type <> 'spouse' OR member_id < related_id)
);
COMMENT ON TABLE member_relationships IS 'parent: member_id is a parent of related_id. Siblings and grandparents are derived.';
CREATE INDEX member_relationships_related_idx ON member_relationships (related_id);

CREATE TABLE member_events (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid        NOT NULL,
  member_id   uuid        NOT NULL,
  happened_on date        NOT NULL,
  title       text        NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 150),
  description text        CHECK (length(description) <= 2000),
  created_at  timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id) ON DELETE CASCADE
);
CREATE INDEX member_events_member_idx ON member_events (member_id, happened_on);

GRANT SELECT, INSERT, UPDATE ON family_members TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE
  ON member_phones, member_addresses, member_emergency_contacts, member_identifications,
     member_relationships, member_events
  TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0004_family_members', 'Family member profiles, contacts, identification, relationships, timeline');

COMMIT;
