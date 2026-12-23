-- Patch:        0008_children
-- Purpose:      Children: birth details, growth, health, school, fees and milestones.
-- Affects:      creates tables children, child_growth, child_vaccinations, child_allergies,
--               child_medications, child_medical_records, child_doctors,
--               child_schools, child_school_fees, child_milestones
-- Depends on:   0004_family_members (family_members), 0007_gallery (media)
-- Rollback:     databases/patches/rollback/0008_children.sql
-- Run manually. The application never runs this file.

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE children (
  member_id     uuid         PRIMARY KEY,
  family_id     uuid         NOT NULL,
  birth_time    time(0),
  birth_place   text         CHECK (length(birth_place) <= 150),
  birth_weight_kg numeric(5,3) CHECK (birth_weight_kg BETWEEN 0.2 AND 10),
  birth_length_cm numeric(4,1) CHECK (birth_length_cm BETWEEN 10 AND 80),
  birth_head_cm numeric(4,1) CHECK (birth_head_cm BETWEEN 10 AND 60),
  birth_weeks   smallint     CHECK (birth_weeks BETWEEN 20 AND 45),
  notes         text         CHECK (length(notes) <= 2000),
  version       integer      NOT NULL DEFAULT 1,
  archived_at   timestamptz,
  created_at    timestamptz  NOT NULL DEFAULT now(),
  updated_at    timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT children_member_family_key UNIQUE (member_id, family_id),
  FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id)
);
COMMENT ON TABLE children IS 'Family members whose growing up is recorded. Name and date of birth are in family_members.';
CREATE INDEX children_family_idx ON children (family_id);
CREATE TRIGGER children_set_updated_at BEFORE UPDATE ON children
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE child_growth (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  child_id      uuid        NOT NULL,
  measured_on   date       NOT NULL,
  height_cm     numeric(5,1) CHECK (height_cm BETWEEN 10 AND 250),
  weight_kg     numeric(6,3) CHECK (weight_kg BETWEEN 0.2 AND 300),
  head_cm       numeric(4,1) CHECK (head_cm BETWEEN 10 AND 80),
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(height_cm, weight_kg, head_cm) > 0),
  FOREIGN KEY (child_id, family_id) REFERENCES children (member_id, family_id)
);
CREATE INDEX child_growth_child_idx ON child_growth (child_id);
CREATE TRIGGER child_growth_set_updated_at BEFORE UPDATE ON child_growth
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE child_vaccinations (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  child_id      uuid        NOT NULL,
  vaccine       text        NOT NULL CHECK (length(vaccine) BETWEEN 1 AND 150),
  dose          text        CHECK (length(dose) <= 60),
  due_on        date,
  given_on      date,
  clinic        text        CHECK (length(clinic) <= 150),
  batch         text        CHECK (length(batch) <= 60),
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(due_on, given_on) > 0),
  FOREIGN KEY (child_id, family_id) REFERENCES children (member_id, family_id)
);
CREATE INDEX child_vaccinations_child_idx ON child_vaccinations (child_id);
CREATE TRIGGER child_vaccinations_set_updated_at BEFORE UPDATE ON child_vaccinations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE child_allergies (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  child_id      uuid        NOT NULL,
  allergen      text        NOT NULL CHECK (length(allergen) BETWEEN 1 AND 150),
  severity      text        CHECK (severity IN ('mild', 'moderate', 'severe')),
  reaction      text        CHECK (length(reaction) <= 500),
  noticed_on    date,
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (child_id, family_id) REFERENCES children (member_id, family_id)
);
CREATE INDEX child_allergies_child_idx ON child_allergies (child_id);
CREATE TRIGGER child_allergies_set_updated_at BEFORE UPDATE ON child_allergies
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE child_medications (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  child_id      uuid        NOT NULL,
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
  dosage        text        CHECK (length(dosage) <= 200),
  prescribed_by text     CHECK (length(prescribed_by) <= 150),
  started_on    date,
  ended_on      date,
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (ended_on >= started_on),
  FOREIGN KEY (child_id, family_id) REFERENCES children (member_id, family_id)
);
CREATE INDEX child_medications_child_idx ON child_medications (child_id);
CREATE TRIGGER child_medications_set_updated_at BEFORE UPDATE ON child_medications
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE child_medical_records (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  child_id      uuid        NOT NULL,
  kind          text        NOT NULL CHECK (kind IN ('checkup', 'illness', 'hospital', 'test', 'dental', 'other')),
  title         text        NOT NULL CHECK (length(title) BETWEEN 1 AND 150),
  happened_on   date       NOT NULL,
  place         text        CHECK (length(place) <= 150),
  doctor        text        CHECK (length(doctor) <= 150),
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (child_id, family_id) REFERENCES children (member_id, family_id)
);
CREATE INDEX child_medical_records_child_idx ON child_medical_records (child_id);
CREATE TRIGGER child_medical_records_set_updated_at BEFORE UPDATE ON child_medical_records
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE child_doctors (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  child_id      uuid        NOT NULL,
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
  specialty     text        CHECK (length(specialty) <= 100),
  clinic        text        CHECK (length(clinic) <= 150),
  phone         text        CHECK (length(phone) <= 30),
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (child_id, family_id) REFERENCES children (member_id, family_id)
);
CREATE INDEX child_doctors_child_idx ON child_doctors (child_id);
CREATE TRIGGER child_doctors_set_updated_at BEFORE UPDATE ON child_doctors
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE child_schools (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  child_id      uuid        NOT NULL,
  school        text        NOT NULL CHECK (length(school) BETWEEN 1 AND 150),
  level         text        CHECK (length(level) <= 100),
  teacher       text        CHECK (length(teacher) <= 150),
  teacher_phone text     CHECK (length(teacher_phone) <= 30),
  teacher_email text     CHECK (length(teacher_email) <= 254),
  started_on    date,
  ended_on      date,
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (ended_on >= started_on),
  FOREIGN KEY (child_id, family_id) REFERENCES children (member_id, family_id)
);
CREATE INDEX child_schools_child_idx ON child_schools (child_id);
CREATE TRIGGER child_schools_set_updated_at BEFORE UPDATE ON child_schools
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE child_school_fees (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  child_id      uuid        NOT NULL,
  description   text       NOT NULL CHECK (length(description) BETWEEN 1 AND 150),
  amount        numeric(12,2) NOT NULL CHECK (amount >= 0),
  due_on        date,
  paid_on       date,
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (child_id, family_id) REFERENCES children (member_id, family_id)
);
CREATE INDEX child_school_fees_child_idx ON child_school_fees (child_id);
CREATE TRIGGER child_school_fees_set_updated_at BEFORE UPDATE ON child_school_fees
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE child_milestones (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  child_id      uuid        NOT NULL,
  kind          text        NOT NULL CHECK (kind IN ('first_words', 'first_steps', 'first_tooth', 'health', 'learning', 'social', 'other')),
  title         text        NOT NULL CHECK (length(title) BETWEEN 1 AND 150),
  happened_on   date       NOT NULL,
  media_id      uuid,
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (media_id, family_id) REFERENCES media (id, family_id) ON DELETE SET NULL (media_id),
  FOREIGN KEY (child_id, family_id) REFERENCES children (member_id, family_id)
);
CREATE INDEX child_milestones_child_idx ON child_milestones (child_id);
CREATE TRIGGER child_milestones_set_updated_at BEFORE UPDATE ON child_milestones
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT, INSERT, UPDATE ON children TO iprfamily_vault;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON child_growth, child_vaccinations, child_allergies, child_medications,
     child_medical_records, child_doctors, child_schools, child_school_fees, child_milestones
  TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0008_children', 'Children with growth, health, school and milestones');

COMMIT;
