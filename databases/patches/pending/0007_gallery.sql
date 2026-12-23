-- Patch:        0007_gallery
-- Purpose:      Photo and video gallery: media, albums, tags, people and favourites.
-- Affects:      creates tables media, albums, album_media, media_tags, media_members,
--               media_favourites
-- Depends on:   0004_family_members (family_members, families, users)
-- Rollback:     databases/patches/rollback/0007_gallery.sql
-- Run manually. The application never runs this file.

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE media (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL REFERENCES families (id),
  kind          text        NOT NULL CHECK (kind IN ('photo', 'video')),
  storage_key   text        NOT NULL,
  preview_key   text,
  thumbnail_key text,
  original_name text        NOT NULL CHECK (length(original_name) BETWEEN 1 AND 255),
  mime_type     text        NOT NULL,
  size_bytes    bigint      NOT NULL CHECK (size_bytes > 0),
  sha256        bytea       NOT NULL CHECK (octet_length(sha256) = 32),
  width         integer     CHECK (width > 0),
  height        integer     CHECK (height > 0),
  taken_at      timestamp   NOT NULL,
  category      text        CHECK (category IN ('everyday', 'celebration', 'holiday', 'school', 'sports', 'other')),
  caption       text        CHECK (length(caption) BETWEEN 1 AND 200),
  description   text        CHECK (length(description) <= 2000),
  visibility    text        NOT NULL DEFAULT 'family' CHECK (visibility IN ('family', 'private')),
  version       integer     NOT NULL DEFAULT 1,
  created_by    uuid        NOT NULL,
  trashed_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_id_family_key UNIQUE (id, family_id),
  CONSTRAINT media_storage_key UNIQUE (storage_key),
  CONSTRAINT media_photo_check CHECK (kind = 'video' OR (preview_key IS NOT NULL AND thumbnail_key IS NOT NULL)),
  FOREIGN KEY (created_by, family_id) REFERENCES users (id, family_id)
);
COMMENT ON COLUMN media.taken_at IS 'The clock where it was taken, as cameras record it, so without a time zone.';
COMMENT ON COLUMN media.preview_key IS 'Smaller copy for the screen, without hidden data such as the location. The original is kept too.';
COMMENT ON COLUMN media.visibility IS 'private: only the person who added it can see it, not even administrators.';
CREATE INDEX media_timeline_idx ON media (family_id, taken_at DESC, id);
CREATE INDEX media_sha256_idx ON media (family_id, sha256);
CREATE TRIGGER media_set_updated_at BEFORE UPDATE ON media
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE albums (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid        NOT NULL REFERENCES families (id),
  title       text        NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 100),
  description text        CHECK (length(description) <= 2000),
  visibility  text        NOT NULL DEFAULT 'family' CHECK (visibility IN ('family', 'private')),
  version     integer     NOT NULL DEFAULT 1,
  created_by  uuid        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT albums_id_family_key UNIQUE (id, family_id),
  FOREIGN KEY (created_by, family_id) REFERENCES users (id, family_id)
);
CREATE INDEX albums_family_idx ON albums (family_id);
CREATE TRIGGER albums_set_updated_at BEFORE UPDATE ON albums
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE album_media (
  album_id  uuid        NOT NULL,
  media_id  uuid        NOT NULL,
  family_id uuid        NOT NULL,
  added_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (album_id, media_id),
  FOREIGN KEY (album_id, family_id) REFERENCES albums (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (media_id, family_id) REFERENCES media (id, family_id) ON DELETE CASCADE
);
CREATE INDEX album_media_media_idx ON album_media (media_id);

CREATE TABLE media_tags (
  media_id uuid NOT NULL REFERENCES media (id) ON DELETE CASCADE,
  tag      text NOT NULL CHECK (tag = lower(btrim(tag)) AND length(tag) BETWEEN 1 AND 40),
  PRIMARY KEY (media_id, tag)
);

CREATE TABLE media_members (
  media_id  uuid NOT NULL,
  member_id uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (media_id, member_id),
  FOREIGN KEY (media_id, family_id) REFERENCES media (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id)
);
CREATE INDEX media_members_member_idx ON media_members (member_id);

CREATE TABLE media_favourites (
  media_id uuid NOT NULL REFERENCES media (id) ON DELETE CASCADE,
  user_id  uuid NOT NULL REFERENCES users (id),
  PRIMARY KEY (media_id, user_id)
);
COMMENT ON TABLE media_favourites IS 'Each person has their own favourites.';

GRANT SELECT, INSERT, UPDATE, DELETE ON media, albums TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE
  ON album_media, media_tags, media_members, media_favourites TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0007_gallery', 'Photo and video gallery with albums, tags and favourites');

COMMIT;
