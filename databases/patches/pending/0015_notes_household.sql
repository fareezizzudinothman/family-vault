-- Patch:        0015_notes_household
-- Purpose:      Family notes, subscriptions, and for the inventory the condition and
--               maintenance of things.
-- Affects:      creates tables notes, note_members, note_documents, note_photos,
--               note_favourites, subscriptions, subscription_documents, asset_maintenance;
--               adds the empty column assets.condition
-- Depends on:   0003_user_management (users), 0004_family_members (family_members),
--               0005_documents (documents), 0007_gallery (media), 0011_property (assets)
-- Rollback:     databases/patches/rollback/0015_notes_household.sql
-- Run manually. The application never runs this file.

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE notes (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL REFERENCES families (id),
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
  body          text        CHECK (length(body) <= 20000),
  category      text        NOT NULL CHECK (category IN ('general', 'household', 'shopping', 'school', 'travel', 'recipe', 'idea', 'other')),
  visibility    text        NOT NULL CHECK (visibility IN ('family', 'private')),
  tags          text[]      NOT NULL DEFAULT '{}' CHECK (cardinality(tags) <= 20),
  pinned        boolean     NOT NULL DEFAULT false,
  created_by    uuid        REFERENCES users (id) ON DELETE SET NULL,
  version       integer     NOT NULL DEFAULT 1,
  archived_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, family_id)
);
COMMENT ON COLUMN notes.body IS 'Plain text with a few marks, such as **bold** and "- [ ] task". Never HTML.';
COMMENT ON COLUMN notes.visibility IS 'private: only for created_by.';
COMMENT ON COLUMN notes.archived_at IS 'When the note was moved to the trash.';
CREATE INDEX notes_family_idx ON notes (family_id);
CREATE TRIGGER notes_set_updated_at BEFORE UPDATE ON notes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE note_members (
  note_id   uuid NOT NULL,
  member_id uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (note_id, member_id),
  FOREIGN KEY (note_id, family_id) REFERENCES notes (id, family_id) ON DELETE CASCADE,
  CONSTRAINT note_members_member_fkey FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id)
);
CREATE INDEX note_members_member_idx ON note_members (member_id);

CREATE TABLE note_documents (
  note_id     uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (note_id, document_id),
  FOREIGN KEY (note_id, family_id) REFERENCES notes (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX note_documents_document_idx ON note_documents (document_id);

CREATE TABLE note_photos (
  note_id   uuid NOT NULL,
  media_id  uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (note_id, media_id),
  FOREIGN KEY (note_id, family_id) REFERENCES notes (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (media_id, family_id) REFERENCES media (id, family_id) ON DELETE CASCADE
);
CREATE INDEX note_photos_media_idx ON note_photos (media_id);

CREATE TABLE note_favourites (
  user_id   uuid NOT NULL,
  note_id   uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (user_id, note_id),
  FOREIGN KEY (user_id, family_id) REFERENCES users (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (note_id, family_id) REFERENCES notes (id, family_id) ON DELETE CASCADE
);
CREATE INDEX note_favourites_note_idx ON note_favourites (note_id);

CREATE TABLE subscriptions (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL REFERENCES families (id),
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  provider      text        CHECK (length(provider) <= 150),
  kind          text        NOT NULL CHECK (kind IN ('streaming', 'music', 'software', 'storage', 'news', 'games', 'membership', 'other')),
  payer_id      uuid,
  amount        numeric(14,2) NOT NULL CHECK (amount >= 0),
  frequency     text        NOT NULL CHECK (frequency IN ('monthly', 'quarterly', 'half_yearly', 'yearly')),
  started_on    date,
  renews_on     date,
  ends_on       date,
  notes         text        CHECK (length(notes) <= 2000),
  created_by    uuid        REFERENCES users (id) ON DELETE SET NULL,
  version       integer     NOT NULL DEFAULT 1,
  archived_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, family_id),
  CONSTRAINT subscriptions_payer_fkey FOREIGN KEY (payer_id, family_id) REFERENCES family_members (id, family_id)
);
COMMENT ON COLUMN subscriptions.renews_on IS 'One known renewal. Later ones are counted from it.';
COMMENT ON COLUMN subscriptions.ends_on IS 'The last day after it was cancelled.';
CREATE INDEX subscriptions_family_idx ON subscriptions (family_id);
CREATE INDEX subscriptions_payer_idx ON subscriptions (payer_id);
CREATE TRIGGER subscriptions_set_updated_at BEFORE UPDATE ON subscriptions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE subscription_documents (
  subscription_id uuid NOT NULL,
  document_id     uuid NOT NULL,
  family_id       uuid NOT NULL,
  PRIMARY KEY (subscription_id, document_id),
  FOREIGN KEY (subscription_id, family_id) REFERENCES subscriptions (id, family_id),
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX subscription_documents_document_idx ON subscription_documents (document_id);

ALTER TABLE assets ADD COLUMN condition text
  CHECK (condition IN ('new', 'good', 'worn', 'broken'));

CREATE TABLE asset_maintenance (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid        NOT NULL,
  asset_id   uuid        NOT NULL,
  title      text        NOT NULL CHECK (length(title) BETWEEN 1 AND 150),
  done_on    date        NOT NULL,
  cost       numeric(12,2) CHECK (cost >= 0),
  contractor text        CHECK (length(contractor) <= 150),
  phone      text        CHECK (length(phone) <= 30),
  note       text        CHECK (length(note) <= 2000),
  version    integer     NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (asset_id, family_id) REFERENCES assets (id, family_id)
);
CREATE INDEX asset_maintenance_owner_idx ON asset_maintenance (asset_id, done_on);
CREATE TRIGGER asset_maintenance_set_updated_at BEFORE UPDATE ON asset_maintenance
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT, INSERT, UPDATE ON subscriptions TO iprfamily_vault;
-- Notes in the trash can be deleted for good.
GRANT SELECT, INSERT, UPDATE, DELETE ON notes, asset_maintenance TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE
  ON note_members, note_documents, note_photos, note_favourites, subscription_documents
  TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0015_notes_household', 'Notes, subscriptions, and condition and maintenance of assets');

COMMIT;
