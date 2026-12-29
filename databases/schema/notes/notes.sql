-- Reference copy of the current structure. Do not run: use databases/patches.
-- Schema: family_vault. Introduced by 0015_notes_household.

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

GRANT SELECT, INSERT, UPDATE, DELETE ON notes TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE ON note_members, note_documents, note_photos, note_favourites
  TO iprfamily_vault;
