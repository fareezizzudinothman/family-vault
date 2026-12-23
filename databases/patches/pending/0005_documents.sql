-- Patch:        0005_documents
-- Purpose:      Document vault: documents, file versions, tags, links to family
--               members, and uploads that are not saved as a document yet.
-- Affects:      creates tables documents, document_versions, document_tags,
--               document_members, uploads
-- Depends on:   0004_family_members (family_members, families, users)
-- Rollback:     databases/patches/rollback/0005_documents.sql
-- Run manually. The application never runs this file.

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE documents (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id       uuid        NOT NULL REFERENCES families (id),
  title           text        NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  category        text        NOT NULL CHECK (category IN ('identity', 'personal', 'family', 'education', 'medical', 'financial', 'legal', 'property', 'insurance', 'vehicle')),
  description     text        CHECK (length(description) <= 2000),
  issued_on       date,
  expires_on      date,
  visibility      text        NOT NULL DEFAULT 'family' CHECK (visibility IN ('family', 'private')),
  current_version integer     NOT NULL DEFAULT 1,
  version         integer     NOT NULL DEFAULT 1,
  created_by      uuid        NOT NULL,
  trashed_at      timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT documents_id_family_key UNIQUE (id, family_id),
  CONSTRAINT documents_creator_fkey FOREIGN KEY (created_by, family_id) REFERENCES users (id, family_id),
  CONSTRAINT documents_dates_check CHECK (expires_on >= issued_on)
);
COMMENT ON COLUMN documents.visibility IS 'private: only the person who added it can see it, not even administrators.';
COMMENT ON COLUMN documents.current_version IS 'Number of the newest file in document_versions.';
COMMENT ON COLUMN documents.version IS 'Increases with every edit, so two people editing at once cannot overwrite each other.';
CREATE INDEX documents_family_idx ON documents (family_id, created_at DESC);
CREATE INDEX documents_expiry_idx ON documents (family_id, expires_on) WHERE expires_on IS NOT NULL;
CREATE TRIGGER documents_set_updated_at BEFORE UPDATE ON documents
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE document_versions (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  document_id   uuid        NOT NULL,
  number        integer     NOT NULL CHECK (number >= 1),
  storage_key   text        NOT NULL,
  original_name text        NOT NULL CHECK (length(original_name) BETWEEN 1 AND 255),
  mime_type     text        NOT NULL,
  size_bytes    bigint      NOT NULL CHECK (size_bytes > 0),
  sha256        bytea       NOT NULL CHECK (octet_length(sha256) = 32),
  uploaded_by   uuid        NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT document_versions_number_key UNIQUE (document_id, number),
  CONSTRAINT document_versions_storage_key UNIQUE (storage_key),
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by, family_id) REFERENCES users (id, family_id)
);
CREATE INDEX document_versions_sha256_idx ON document_versions (family_id, sha256);

CREATE TABLE document_tags (
  document_id uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
  tag         text NOT NULL CHECK (tag = lower(btrim(tag)) AND length(tag) BETWEEN 1 AND 40),
  PRIMARY KEY (document_id, tag)
);

CREATE TABLE document_members (
  document_id uuid NOT NULL,
  member_id   uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (document_id, member_id),
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id)
);
CREATE INDEX document_members_member_idx ON document_members (member_id);

CREATE TABLE uploads (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  user_id       uuid        NOT NULL,
  storage_key   text        NOT NULL,
  original_name text        NOT NULL CHECK (length(original_name) BETWEEN 1 AND 255),
  mime_type     text        NOT NULL,
  extension     text        NOT NULL,
  size_bytes    bigint      NOT NULL CHECK (size_bytes > 0),
  sha256        bytea       NOT NULL CHECK (octet_length(sha256) = 32),
  created_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, family_id) REFERENCES users (id, family_id)
);
COMMENT ON TABLE uploads IS 'Files in storage/temp that are not saved as a document yet. Removed after one day.';
CREATE INDEX uploads_user_idx ON uploads (user_id);
CREATE INDEX uploads_created_idx ON uploads (created_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON documents TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE
  ON document_versions, document_tags, document_members, uploads TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0005_documents', 'Document vault with versions, tags, trash and expiry dates');

COMMIT;
