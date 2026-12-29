-- Patch:        0013_contacts_emergency
-- Purpose:      A contacts directory, and emergency profiles with conditions, allergies
--               and medicines.
-- Affects:      creates tables contacts, contact_documents, emergency_profiles,
--               emergency_profile_documents, emergency_conditions, emergency_allergies,
--               emergency_medications. Changes no existing table.
-- Depends on:   0004_family_members (family_members), 0005_documents (documents)
-- Rollback:     databases/patches/rollback/0013_contacts_emergency.sql
-- Run manually. The application never runs this file.

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE contacts (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL REFERENCES families (id),
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
  kind          text        NOT NULL CHECK (kind IN ('relative', 'friend', 'emergency', 'doctor', 'hospital', 'school', 'teacher', 'insurance_agent', 'bank', 'lawyer', 'property_agent', 'workshop', 'service', 'other')),
  organisation  text        CHECK (length(organisation) <= 150),
  phone         text        CHECK (length(phone) <= 30),
  other_phone   text        CHECK (length(other_phone) <= 30),
  whatsapp      text        CHECK (length(whatsapp) <= 30),
  email         text        CHECK (length(email) <= 254),
  address       text        CHECK (length(address) <= 300),
  notes         text        CHECK (length(notes) <= 2000),
  favourite     boolean     NOT NULL DEFAULT false,
  created_by    uuid        REFERENCES users (id) ON DELETE SET NULL,
  version       integer     NOT NULL DEFAULT 1,
  archived_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, family_id)
);
CREATE INDEX contacts_family_idx ON contacts (family_id);
CREATE TRIGGER contacts_set_updated_at BEFORE UPDATE ON contacts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE contact_documents (
  contact_id uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (contact_id, document_id),
  FOREIGN KEY (contact_id, family_id) REFERENCES contacts (id, family_id),
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX contact_documents_document_idx ON contact_documents (document_id);

GRANT SELECT, INSERT, UPDATE ON contacts TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE ON contact_documents TO iprfamily_vault;

CREATE TABLE emergency_profiles (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id      uuid        NOT NULL REFERENCES families (id),
  member_id      uuid        NOT NULL,
  hospital       text        CHECK (length(hospital) <= 150),
  hospital_phone text        CHECK (length(hospital_phone) <= 30),
  doctor         text        CHECK (length(doctor) <= 150),
  doctor_phone   text        CHECK (length(doctor_phone) <= 30),
  card_provider  text        CHECK (length(card_provider) <= 150),
  card_number    text        CHECK (length(card_number) <= 60),
  instructions   text        CHECK (length(instructions) <= 4000),
  checked_on     date        NOT NULL,
  created_by     uuid        REFERENCES users (id) ON DELETE SET NULL,
  version        integer     NOT NULL DEFAULT 1,
  archived_at    timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, family_id),
  CONSTRAINT emergency_profiles_member_key UNIQUE (member_id),
  CONSTRAINT emergency_profiles_member_fkey FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id)
);
COMMENT ON TABLE emergency_profiles IS 'Health information: only with the emergency.view permission, and every opening is logged. Blood group and emergency contacts are in family_members.';
CREATE INDEX emergency_profiles_family_idx ON emergency_profiles (family_id);
CREATE TRIGGER emergency_profiles_set_updated_at BEFORE UPDATE ON emergency_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE emergency_profile_documents (
  emergency_profile_id uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (emergency_profile_id, document_id),
  FOREIGN KEY (emergency_profile_id, family_id) REFERENCES emergency_profiles (id, family_id),
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX emergency_profile_documents_document_idx ON emergency_profile_documents (document_id);

CREATE TABLE emergency_conditions (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  profile_id    uuid        NOT NULL,
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
  since         date,
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (profile_id, family_id) REFERENCES emergency_profiles (id, family_id)
);
CREATE INDEX emergency_conditions_profile_idx ON emergency_conditions (profile_id);
CREATE TRIGGER emergency_conditions_set_updated_at BEFORE UPDATE ON emergency_conditions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE emergency_allergies (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  profile_id    uuid        NOT NULL,
  allergen      text        NOT NULL CHECK (length(allergen) BETWEEN 1 AND 150),
  severity      text        CHECK (severity IN ('mild', 'moderate', 'severe')),
  reaction      text        CHECK (length(reaction) <= 500),
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (profile_id, family_id) REFERENCES emergency_profiles (id, family_id)
);
CREATE INDEX emergency_allergies_profile_idx ON emergency_allergies (profile_id);
CREATE TRIGGER emergency_allergies_set_updated_at BEFORE UPDATE ON emergency_allergies
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE emergency_medications (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  profile_id    uuid        NOT NULL,
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
  dosage        text        CHECK (length(dosage) <= 200),
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (profile_id, family_id) REFERENCES emergency_profiles (id, family_id)
);
CREATE INDEX emergency_medications_profile_idx ON emergency_medications (profile_id);
CREATE TRIGGER emergency_medications_set_updated_at BEFORE UPDATE ON emergency_medications
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT, INSERT, UPDATE ON emergency_profiles TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE ON emergency_profile_documents TO iprfamily_vault;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON emergency_conditions, emergency_allergies, emergency_medications TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0013_contacts_emergency', 'Contacts and emergency profiles');

COMMIT;
