-- Reference copy of the current structure. Do not run: use databases/patches.
-- Schema: family_vault. Introduced by 0013_contacts_emergency.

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
