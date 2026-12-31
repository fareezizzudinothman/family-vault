-- All tables of Family Vault, for a new, empty database: npm run db:setup
-- The parts are the patches 0001 to 0016, in order. Never run by the app itself.
-- Do not change this file for a database that exists. Write a new SQL file for the change,
-- run it with npm run db:apply, and add the same text at the end here.

-- Patch:        0001_core_foundation
-- Purpose:      Record which patches were applied, and provide the shared
--               updated_at trigger function that later tables will use.
-- Affects:      creates schema family_vault, in it: creates table schema_patches, creates function set_updated_at()
-- Depends on:   role iprfamily_vault (made by create-app-user.sh)

BEGIN;

CREATE SCHEMA family_vault;
SET LOCAL search_path = family_vault;

CREATE TABLE schema_patches (
  patch_name  text        PRIMARY KEY CHECK (patch_name ~ '^[0-9]{4}_[a-z0-9_]+$'),
  description text        NOT NULL,
  applied_at  timestamptz NOT NULL DEFAULT now(),
  applied_by  text        NOT NULL DEFAULT current_user
);

COMMENT ON TABLE schema_patches IS 'Manually applied SQL patches. Written by the patches, read-only to the application.';

CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION set_updated_at() IS 'BEFORE UPDATE trigger: keeps updated_at current.';

-- The application may use the schema but not create objects in it.
GRANT USAGE ON SCHEMA family_vault TO iprfamily_vault;
GRANT SELECT ON schema_patches TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0001_core_foundation', 'Patch ledger and shared updated_at trigger function');

COMMIT;

-- Patch:        0002_authentication
-- Purpose:      User accounts, login sessions, password recovery, login
--               throttling and optional two-step login (TOTP).
-- Affects:      creates tables users, sessions, password_reset_tokens,
--               login_attempts, user_totp, user_recovery_codes
-- Depends on:   0001_core_foundation (schema_patches, set_updated_at)

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE users (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email               text        NOT NULL CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 254),
  display_name        text        NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 100),
  password_hash       text        NOT NULL CHECK (password_hash LIKE '$argon2id$%'),
  password_changed_at timestamptz NOT NULL DEFAULT now(),
  is_active           boolean     NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_key UNIQUE (email)
);
COMMENT ON TABLE users IS 'Login accounts. Deactivated with is_active, never deleted by the application.';
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Only SHA-256 hashes of tokens are stored, so a leaked backup cannot be used to log in.
CREATE TABLE sessions (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash   bytea       NOT NULL CHECK (octet_length(token_hash) = 32),
  stage        text        NOT NULL CHECK (stage IN ('mfa_pending', 'active')),
  ip_address   inet,
  user_agent   text        CHECK (length(user_agent) <= 300),
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  CONSTRAINT sessions_token_hash_key UNIQUE (token_hash)
);
COMMENT ON COLUMN sessions.stage IS 'mfa_pending: password accepted, code still required; grants no access.';
CREATE INDEX sessions_user_id_idx ON sessions (user_id);
CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);

CREATE TABLE password_reset_tokens (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash bytea       NOT NULL CHECK (octet_length(token_hash) = 32),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  CONSTRAINT password_reset_tokens_token_hash_key UNIQUE (token_hash)
);
CREATE INDEX password_reset_tokens_user_id_idx ON password_reset_tokens (user_id, created_at);

-- The email is stored as a hash: people sometimes type a password into that field.
CREATE TABLE login_attempts (
  id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email_hash   bytea       NOT NULL CHECK (octet_length(email_hash) = 32),
  ip_address   inet        NOT NULL,
  outcome      text        NOT NULL CHECK (outcome IN ('failed', 'password_ok', 'success', 'blocked')),
  attempted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_attempts_email_idx ON login_attempts (email_hash, attempted_at);
CREATE INDEX login_attempts_ip_idx ON login_attempts (ip_address, attempted_at);

CREATE TABLE user_totp (
  user_id          uuid        PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  secret_encrypted bytea       NOT NULL,
  confirmed_at     timestamptz,
  last_used_step   bigint,
  created_at       timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN user_totp.secret_encrypted IS 'AES-256-GCM with APP_ENCRYPTION_KEY: 12-byte nonce, 16-byte tag, ciphertext.';
COMMENT ON COLUMN user_totp.confirmed_at IS 'Two-step login is required only once this is set.';
COMMENT ON COLUMN user_totp.last_used_step IS 'Prevents a code from being used twice.';

CREATE TABLE user_recovery_codes (
  id        uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id   uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  code_hash bytea       NOT NULL CHECK (octet_length(code_hash) = 32),
  used_at   timestamptz,
  CONSTRAINT user_recovery_codes_user_code_key UNIQUE (user_id, code_hash)
);

GRANT SELECT, INSERT, UPDATE ON users TO iprfamily_vault;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON sessions, password_reset_tokens, login_attempts, user_totp, user_recovery_codes
  TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0002_authentication', 'Users, sessions, password recovery, login throttling, two-step login');

COMMIT;

-- Patch:        0003_user_management
-- Purpose:      Families, roles, individual permissions, invitations, audit log.
-- Affects:      creates tables families, user_permissions, invitations, audit_log
--               adds columns family_id and role to users
-- Existing data: accounts created before this patch are placed in one family called
--               "My Family". The oldest active account becomes Super Admin and the
--               others Adult Member. Nothing is deleted.
-- Depends on:   0002_authentication (users)

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE families (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text        NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE families IS 'Isolation boundary: every record belongs to exactly one family.';
CREATE TRIGGER families_set_updated_at BEFORE UPDATE ON families
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE users
  ADD COLUMN family_id uuid REFERENCES families (id),
  ADD COLUMN role text CHECK (role IN ('super_admin', 'family_admin', 'adult', 'viewer', 'child'));

INSERT INTO families (name) SELECT 'My Family' WHERE EXISTS (SELECT 1 FROM users);
UPDATE users SET
  family_id = (SELECT id FROM families),
  role = CASE
    WHEN id = (SELECT id FROM users ORDER BY is_active DESC, created_at, id LIMIT 1)
    THEN 'super_admin' ELSE 'adult' END;

ALTER TABLE users
  ALTER COLUMN family_id SET NOT NULL,
  ALTER COLUMN role SET NOT NULL,
  -- Lets other tables require that a user belongs to the same family.
  ADD CONSTRAINT users_id_family_key UNIQUE (id, family_id);
CREATE INDEX users_family_id_idx ON users (family_id);

CREATE TABLE user_permissions (
  user_id    uuid    NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  permission text    NOT NULL CHECK (permission ~ '^[a-z_]+\.[a-z_]+$'),
  allowed    boolean NOT NULL,
  PRIMARY KEY (user_id, permission)
);
COMMENT ON TABLE user_permissions IS 'Exceptions to what the role allows. Role defaults are in the application code.';

CREATE TABLE invitations (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid        NOT NULL REFERENCES families (id),
  email       text        NOT NULL CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 254),
  role        text        NOT NULL CHECK (role IN ('super_admin', 'family_admin', 'adult', 'viewer', 'child')),
  token_hash  bytea       NOT NULL CHECK (octet_length(token_hash) = 32),
  invited_by  uuid        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at  timestamptz,
  CONSTRAINT invitations_token_hash_key UNIQUE (token_hash),
  CONSTRAINT invitations_inviter_fkey FOREIGN KEY (invited_by, family_id) REFERENCES users (id, family_id)
);
-- At most one open invitation per person and family.
CREATE UNIQUE INDEX invitations_open_key ON invitations (family_id, email)
  WHERE accepted_at IS NULL AND revoked_at IS NULL;

CREATE TABLE audit_log (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  family_id   uuid        NOT NULL REFERENCES families (id),
  actor_id    uuid        REFERENCES users (id),
  action      text        NOT NULL CHECK (action ~ '^[a-z_]+\.[a-z_]+$'),
  target_type text,
  target_id   uuid,
  details     jsonb       NOT NULL DEFAULT '{}',
  ip_address  inet,
  created_at  timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE audit_log IS 'Append-only: the application may add and read rows, not change or delete them.';
CREATE INDEX audit_log_family_idx ON audit_log (family_id, id DESC);

GRANT SELECT, INSERT, UPDATE ON families, invitations TO iprfamily_vault;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_permissions TO iprfamily_vault;
GRANT SELECT, INSERT ON audit_log TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0003_user_management', 'Families, roles, permissions, invitations, audit log');

COMMIT;

-- Patch:        0004_family_members
-- Purpose:      Family member profiles with contact details, identification,
--               relationships, photo and timeline.
-- Affects:      creates tables family_members, member_phones, member_addresses,
--               member_emergency_contacts, member_identifications,
--               member_relationships, member_events
-- Depends on:   0003_user_management (families, users)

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

-- Patch:        0005_documents
-- Purpose:      Document vault: documents, file versions, tags, links to family
--               members, and uploads that are not saved as a document yet.
-- Affects:      creates tables documents, document_versions, document_tags,
--               document_members, uploads
-- Depends on:   0004_family_members (family_members, families, users)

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

-- Patch:        0006_system_settings
-- Purpose:      Settings an administrator can change in the app.
-- Affects:      creates table system_settings with its only row
-- Depends on:   0001_core_foundation (set_updated_at)

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE system_settings (
  id           boolean     PRIMARY KEY DEFAULT true CHECK (id),
  settings     jsonb       NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(settings) = 'object'),
  storage_root text        CHECK (storage_root LIKE '/%'),
  logo_key     text,
  version      integer     NOT NULL DEFAULT 1,
  updated_at   timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE system_settings IS 'Always exactly one row. Values that are missing use the defaults of the application.';
COMMENT ON COLUMN system_settings.storage_root IS 'Replaces STORAGE_ROOT after files were moved in the app. NULL means STORAGE_ROOT is used.';
CREATE TRIGGER system_settings_set_updated_at BEFORE UPDATE ON system_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
INSERT INTO system_settings DEFAULT VALUES;

GRANT SELECT, UPDATE ON system_settings TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0006_system_settings', 'Settings that administrators can change in the app');

COMMIT;

-- Patch:        0007_gallery
-- Purpose:      Photo and video gallery: media, albums, tags, people and favourites.
-- Affects:      creates tables media, albums, album_media, media_tags, media_members,
--               media_favourites
-- Depends on:   0004_family_members (family_members, families, users)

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

-- Patch:        0008_children
-- Purpose:      Children: birth details, growth, health, school, fees and milestones.
-- Affects:      creates tables children, child_growth, child_vaccinations, child_allergies,
--               child_medications, child_medical_records, child_doctors,
--               child_schools, child_school_fees, child_milestones
-- Depends on:   0004_family_members (family_members), 0007_gallery (media)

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

-- Patch:        0009_insurance
-- Purpose:      Insurance policies with insured people, documents, claims and payments.
-- Affects:      creates tables insurance_policies, insurance_insured, insurance_documents,
--               insurance_claims, insurance_payments
-- Depends on:   0004_family_members (family_members), 0005_documents (documents)

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE insurance_policies (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id       uuid        NOT NULL REFERENCES families (id),
  category        text        NOT NULL CHECK (category IN ('life', 'medical', 'critical_illness', 'accident', 'education', 'vehicle', 'home', 'travel', 'other')),
  provider        text        NOT NULL CHECK (length(provider) BETWEEN 1 AND 150),
  plan            text        CHECK (length(plan) <= 150),
  policy_number   text        CHECK (length(policy_number) <= 60),
  holder_id       uuid,
  coverage_amount numeric(14,2) CHECK (coverage_amount >= 0),
  premium_amount  numeric(12,2) CHECK (premium_amount >= 0),
  frequency       text        NOT NULL DEFAULT 'yearly' CHECK (frequency IN ('monthly', 'quarterly', 'half_yearly', 'yearly', 'single')),
  starts_on       date,
  expires_on      date,
  renews_on       date,
  agent_name      text        CHECK (length(agent_name) <= 150),
  agent_phone     text        CHECK (length(agent_phone) <= 30),
  agent_email     text        CHECK (length(agent_email) <= 254),
  notes           text        CHECK (length(notes) <= 2000),
  version         integer     NOT NULL DEFAULT 1,
  archived_at     timestamptz,
  created_by      uuid        NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT insurance_policies_id_family_key UNIQUE (id, family_id),
  CONSTRAINT insurance_policies_dates_check CHECK (expires_on >= starts_on),
  CONSTRAINT insurance_policies_holder_fkey FOREIGN KEY (holder_id, family_id) REFERENCES family_members (id, family_id),
  FOREIGN KEY (created_by, family_id) REFERENCES users (id, family_id)
);
COMMENT ON COLUMN insurance_policies.archived_at IS 'Ended or cancelled. Policies are never deleted, because old claims may still matter.';
CREATE INDEX insurance_policies_family_idx ON insurance_policies (family_id);
CREATE TRIGGER insurance_policies_set_updated_at BEFORE UPDATE ON insurance_policies
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE insurance_insured (
  policy_id uuid NOT NULL,
  member_id uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (policy_id, member_id),
  FOREIGN KEY (policy_id, family_id) REFERENCES insurance_policies (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id)
);
CREATE INDEX insurance_insured_member_idx ON insurance_insured (member_id);

CREATE TABLE insurance_documents (
  policy_id   uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (policy_id, document_id),
  FOREIGN KEY (policy_id, family_id) REFERENCES insurance_policies (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX insurance_documents_document_idx ON insurance_documents (document_id);

CREATE TABLE insurance_claims (
  id          uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid          NOT NULL,
  policy_id   uuid          NOT NULL,
  title       text          NOT NULL CHECK (length(title) BETWEEN 1 AND 150),
  status      text          NOT NULL CHECK (status IN ('submitted', 'approved', 'paid', 'rejected')),
  claimed_on  date          NOT NULL,
  amount      numeric(12,2) CHECK (amount >= 0),
  paid_amount numeric(12,2) CHECK (paid_amount >= 0),
  reference   text          CHECK (length(reference) <= 60),
  note        text          CHECK (length(note) <= 2000),
  version     integer       NOT NULL DEFAULT 1,
  created_at  timestamptz   NOT NULL DEFAULT now(),
  updated_at  timestamptz   NOT NULL DEFAULT now(),
  FOREIGN KEY (policy_id, family_id) REFERENCES insurance_policies (id, family_id)
);
CREATE INDEX insurance_claims_policy_idx ON insurance_claims (policy_id);
CREATE TRIGGER insurance_claims_set_updated_at BEFORE UPDATE ON insurance_claims
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE insurance_payments (
  id         uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid          NOT NULL,
  policy_id  uuid          NOT NULL,
  paid_on    date          NOT NULL,
  amount     numeric(12,2) NOT NULL CHECK (amount >= 0),
  reference  text          CHECK (length(reference) <= 60),
  note       text          CHECK (length(note) <= 2000),
  version    integer       NOT NULL DEFAULT 1,
  created_at timestamptz   NOT NULL DEFAULT now(),
  updated_at timestamptz   NOT NULL DEFAULT now(),
  FOREIGN KEY (policy_id, family_id) REFERENCES insurance_policies (id, family_id)
);
CREATE INDEX insurance_payments_policy_idx ON insurance_payments (policy_id);
CREATE TRIGGER insurance_payments_set_updated_at BEFORE UPDATE ON insurance_payments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT, INSERT, UPDATE ON insurance_policies TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE ON insurance_insured, insurance_documents TO iprfamily_vault;
GRANT SELECT, INSERT, UPDATE, DELETE ON insurance_claims, insurance_payments TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0009_insurance', 'Insurance policies, claims and payments');

COMMIT;

-- Patch:        0010_vehicles
-- Purpose:      Vehicles with road tax, service and repair history, workshops, loan and documents.
-- Affects:      creates tables vehicles, vehicle_documents, vehicle_maintenance,
--               vehicle_road_tax, vehicle_workshops
-- Depends on:   0004_family_members (family_members), 0005_documents (documents),
--               0009_insurance (insurance_policies)

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE vehicles (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id            uuid        NOT NULL REFERENCES families (id),
  registration_number  text        NOT NULL CHECK (length(registration_number) BETWEEN 1 AND 20),
  type                 text        NOT NULL CHECK (type IN ('car', 'motorcycle', 'van', 'truck', 'bicycle', 'other')),
  brand                text        NOT NULL CHECK (length(brand) BETWEEN 1 AND 60),
  model                text        CHECK (length(model) <= 80),
  year                 integer     CHECK (year BETWEEN 1900 AND 2100),
  colour               text        CHECK (length(colour) <= 40),
  chassis_number       text        CHECK (length(chassis_number) <= 40),
  engine_number        text        CHECK (length(engine_number) <= 40),
  owner_id             uuid,
  purchased_on         date,
  purchase_price       numeric(12,2) CHECK (purchase_price >= 0),
  mileage              integer     CHECK (mileage >= 0),
  next_service_on      date,
  next_service_mileage integer     CHECK (next_service_mileage >= 0),
  policy_id            uuid,
  loan_lender          text        CHECK (length(loan_lender) <= 150),
  loan_reference       text        CHECK (length(loan_reference) <= 60),
  loan_amount          numeric(12,2) CHECK (loan_amount >= 0),
  loan_monthly         numeric(12,2) CHECK (loan_monthly >= 0),
  loan_starts_on       date,
  loan_ends_on         date,
  notes                text        CHECK (length(notes) <= 2000),
  version              integer     NOT NULL DEFAULT 1,
  archived_at          timestamptz,
  created_by           uuid        NOT NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT vehicles_id_family_key UNIQUE (id, family_id),
  CONSTRAINT vehicles_loan_dates_check CHECK (loan_ends_on >= loan_starts_on),
  CONSTRAINT vehicles_owner_fkey FOREIGN KEY (owner_id, family_id) REFERENCES family_members (id, family_id),
  CONSTRAINT vehicles_policy_fkey FOREIGN KEY (policy_id, family_id) REFERENCES insurance_policies (id, family_id),
  FOREIGN KEY (created_by, family_id) REFERENCES users (id, family_id)
);
COMMENT ON COLUMN vehicles.archived_at IS 'Sold or no longer used. Vehicles are never deleted, so their history stays.';
COMMENT ON COLUMN vehicles.next_service_on IS 'Used until the first service is recorded. After that the latest service says when the next one is.';
-- "WXY 1234" and "wxy1234" are the same plate. A sold vehicle does not block its plate.
CREATE UNIQUE INDEX vehicles_registration_key ON vehicles
  (family_id, upper(replace(registration_number, ' ', ''))) WHERE archived_at IS NULL;
CREATE INDEX vehicles_family_idx ON vehicles (family_id);
CREATE INDEX vehicles_owner_idx ON vehicles (owner_id);
CREATE INDEX vehicles_policy_idx ON vehicles (policy_id);
CREATE TRIGGER vehicles_set_updated_at BEFORE UPDATE ON vehicles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE vehicle_documents (
  vehicle_id  uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (vehicle_id, document_id),
  FOREIGN KEY (vehicle_id, family_id) REFERENCES vehicles (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX vehicle_documents_document_idx ON vehicle_documents (document_id);

CREATE TABLE vehicle_maintenance (
  id           uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id    uuid          NOT NULL,
  vehicle_id   uuid          NOT NULL,
  kind         text          NOT NULL CHECK (kind IN ('service', 'repair', 'tyres', 'inspection', 'other')),
  title        text          NOT NULL CHECK (length(title) BETWEEN 1 AND 150),
  done_on      date          NOT NULL,
  mileage      integer       CHECK (mileage >= 0),
  cost         numeric(12,2) CHECK (cost >= 0),
  workshop     text          CHECK (length(workshop) <= 150),
  next_on      date,
  next_mileage integer       CHECK (next_mileage >= 0),
  note         text          CHECK (length(note) <= 2000),
  version      integer       NOT NULL DEFAULT 1,
  created_at   timestamptz   NOT NULL DEFAULT now(),
  updated_at   timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT vehicle_maintenance_next_check CHECK (kind = 'service' OR (next_on IS NULL AND next_mileage IS NULL)),
  FOREIGN KEY (vehicle_id, family_id) REFERENCES vehicles (id, family_id)
);
CREATE INDEX vehicle_maintenance_vehicle_idx ON vehicle_maintenance (vehicle_id, done_on);
CREATE TRIGGER vehicle_maintenance_set_updated_at BEFORE UPDATE ON vehicle_maintenance
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE vehicle_road_tax (
  id         uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid          NOT NULL,
  vehicle_id uuid          NOT NULL,
  expires_on date          NOT NULL,
  paid_on    date,
  amount     numeric(12,2) CHECK (amount >= 0),
  reference  text          CHECK (length(reference) <= 60),
  note       text          CHECK (length(note) <= 2000),
  version    integer       NOT NULL DEFAULT 1,
  created_at timestamptz   NOT NULL DEFAULT now(),
  updated_at timestamptz   NOT NULL DEFAULT now(),
  FOREIGN KEY (vehicle_id, family_id) REFERENCES vehicles (id, family_id)
);
CREATE INDEX vehicle_road_tax_vehicle_idx ON vehicle_road_tax (vehicle_id, expires_on);
CREATE TRIGGER vehicle_road_tax_set_updated_at BEFORE UPDATE ON vehicle_road_tax
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE vehicle_workshops (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid        NOT NULL,
  vehicle_id uuid        NOT NULL,
  name       text        NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
  phone      text        CHECK (length(phone) <= 30),
  address    text        CHECK (length(address) <= 300),
  note       text        CHECK (length(note) <= 2000),
  version    integer     NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (vehicle_id, family_id) REFERENCES vehicles (id, family_id)
);
CREATE INDEX vehicle_workshops_vehicle_idx ON vehicle_workshops (vehicle_id);
CREATE TRIGGER vehicle_workshops_set_updated_at BEFORE UPDATE ON vehicle_workshops
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT, INSERT, UPDATE ON vehicles TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE ON vehicle_documents TO iprfamily_vault;
GRANT SELECT, INSERT, UPDATE, DELETE ON vehicle_maintenance, vehicle_road_tax, vehicle_workshops TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0010_vehicles', 'Vehicles, road tax, maintenance and workshops');

COMMIT;

-- Patch:        0011_property
-- Purpose:      Properties with owners, rent, loan, bills, maintenance and valuations, and an
--               asset register with warranties, photos and valuations.
-- Affects:      creates tables properties, property_owners, property_documents,
--               property_photos, property_valuations, property_maintenance,
--               property_utilities, assets, asset_documents, asset_photos, asset_valuations
-- Depends on:   0004_family_members, 0005_documents, 0007_gallery, 0009_insurance

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE properties (
  id             uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id      uuid          NOT NULL REFERENCES families (id),
  name           text          NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  type           text          NOT NULL CHECK (type IN ('house', 'apartment', 'land', 'commercial', 'other')),
  usage          text          NOT NULL CHECK (usage IN ('home', 'rented_out', 'rented', 'empty', 'other')),
  address        text          CHECK (length(address) <= 500),
  size           text          CHECK (length(size) <= 60),
  title_number   text          CHECK (length(title_number) <= 60),
  tenure         text          CHECK (tenure IN ('freehold', 'leasehold')),
  lease_ends_on  date,
  purchased_on   date,
  purchase_price numeric(14,2) CHECK (purchase_price >= 0),
  policy_id      uuid,
  rent_monthly   numeric(12,2) CHECK (rent_monthly >= 0),
  rent_contact   text          CHECK (length(rent_contact) <= 150),
  rent_phone     text          CHECK (length(rent_phone) <= 30),
  rent_starts_on date,
  rent_ends_on   date,
  loan_lender    text          CHECK (length(loan_lender) <= 150),
  loan_reference text          CHECK (length(loan_reference) <= 60),
  loan_amount    numeric(14,2) CHECK (loan_amount >= 0),
  loan_monthly   numeric(12,2) CHECK (loan_monthly >= 0),
  loan_starts_on date,
  loan_ends_on   date,
  notes          text          CHECK (length(notes) <= 2000),
  version        integer       NOT NULL DEFAULT 1,
  archived_at    timestamptz,
  created_by     uuid          NOT NULL,
  created_at     timestamptz   NOT NULL DEFAULT now(),
  updated_at     timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT properties_id_family_key UNIQUE (id, family_id),
  CONSTRAINT properties_rent_dates_check CHECK (rent_ends_on >= rent_starts_on),
  CONSTRAINT properties_loan_dates_check CHECK (loan_ends_on >= loan_starts_on),
  CONSTRAINT properties_policy_fkey FOREIGN KEY (policy_id, family_id) REFERENCES insurance_policies (id, family_id),
  FOREIGN KEY (created_by, family_id) REFERENCES users (id, family_id)
);
COMMENT ON COLUMN properties.usage IS '"rented" means that the family is the tenant, so the property is not theirs.';
COMMENT ON COLUMN properties.archived_at IS 'Sold or given up. Properties are never deleted, so their history stays.';
CREATE INDEX properties_family_idx ON properties (family_id);
CREATE INDEX properties_policy_idx ON properties (policy_id);
CREATE TRIGGER properties_set_updated_at BEFORE UPDATE ON properties
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE property_owners (
  property_id uuid         NOT NULL,
  member_id   uuid         NOT NULL,
  family_id   uuid         NOT NULL,
  share       numeric(5,2) CHECK (share > 0 AND share <= 100),
  PRIMARY KEY (property_id, member_id),
  FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id) ON DELETE CASCADE,
  CONSTRAINT property_owners_member_fkey FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id)
);
COMMENT ON COLUMN property_owners.share IS 'In percent. NULL when it is not known.';
CREATE INDEX property_owners_member_idx ON property_owners (member_id);

CREATE TABLE assets (
  id                uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id         uuid          NOT NULL REFERENCES families (id),
  name              text          NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  category          text          NOT NULL CHECK (category IN ('jewellery', 'electronics', 'appliance', 'furniture', 'collectible', 'equipment', 'other')),
  brand             text          CHECK (length(brand) <= 60),
  model             text          CHECK (length(model) <= 80),
  serial_number     text          CHECK (length(serial_number) <= 80),
  owner_id          uuid,
  property_id       uuid,
  place             text          CHECK (length(place) <= 150),
  purchased_on      date,
  purchase_price    numeric(12,2) CHECK (purchase_price >= 0),
  seller            text          CHECK (length(seller) <= 150),
  warranty_until    date,
  warranty_contact  text          CHECK (length(warranty_contact) <= 200),
  notes             text          CHECK (length(notes) <= 2000),
  version           integer       NOT NULL DEFAULT 1,
  archived_at       timestamptz,
  created_by        uuid          NOT NULL,
  created_at        timestamptz   NOT NULL DEFAULT now(),
  updated_at        timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT assets_id_family_key UNIQUE (id, family_id),
  CONSTRAINT assets_owner_fkey FOREIGN KEY (owner_id, family_id) REFERENCES family_members (id, family_id),
  CONSTRAINT assets_property_fkey FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id),
  FOREIGN KEY (created_by, family_id) REFERENCES users (id, family_id)
);
COMMENT ON COLUMN assets.place IS 'Where in the property, such as "Living room".';
COMMENT ON COLUMN assets.archived_at IS 'Sold, given away or lost.';
CREATE INDEX assets_family_idx ON assets (family_id);
CREATE INDEX assets_owner_idx ON assets (owner_id);
CREATE INDEX assets_property_idx ON assets (property_id);
CREATE TRIGGER assets_set_updated_at BEFORE UPDATE ON assets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE property_documents (
  property_id uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (property_id, document_id),
  FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX property_documents_document_idx ON property_documents (document_id);

CREATE TABLE property_photos (
  property_id uuid NOT NULL,
  media_id uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (property_id, media_id),
  FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (media_id, family_id) REFERENCES media (id, family_id) ON DELETE CASCADE
);
CREATE INDEX property_photos_media_idx ON property_photos (media_id);

CREATE TABLE asset_documents (
  asset_id uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (asset_id, document_id),
  FOREIGN KEY (asset_id, family_id) REFERENCES assets (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX asset_documents_document_idx ON asset_documents (document_id);

CREATE TABLE asset_photos (
  asset_id uuid NOT NULL,
  media_id uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (asset_id, media_id),
  FOREIGN KEY (asset_id, family_id) REFERENCES assets (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (media_id, family_id) REFERENCES media (id, family_id) ON DELETE CASCADE
);
CREATE INDEX asset_photos_media_idx ON asset_photos (media_id);

CREATE TABLE property_valuations (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid        NOT NULL,
  property_id uuid NOT NULL,
  valued_on  date        NOT NULL,
  amount     numeric(14,2) NOT NULL CHECK (amount >= 0),
  source     text        CHECK (length(source) <= 150),
  note       text        CHECK (length(note) <= 2000),
  version    integer     NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id)
);
CREATE INDEX property_valuations_owner_idx ON property_valuations (property_id, valued_on);
CREATE TRIGGER property_valuations_set_updated_at BEFORE UPDATE ON property_valuations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE asset_valuations (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid        NOT NULL,
  asset_id uuid NOT NULL,
  valued_on  date        NOT NULL,
  amount     numeric(14,2) NOT NULL CHECK (amount >= 0),
  source     text        CHECK (length(source) <= 150),
  note       text        CHECK (length(note) <= 2000),
  version    integer     NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (asset_id, family_id) REFERENCES assets (id, family_id)
);
CREATE INDEX asset_valuations_owner_idx ON asset_valuations (asset_id, valued_on);
CREATE TRIGGER asset_valuations_set_updated_at BEFORE UPDATE ON asset_valuations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE property_maintenance (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid        NOT NULL,
  property_id uuid NOT NULL,
  title      text        NOT NULL CHECK (length(title) BETWEEN 1 AND 150),
  done_on    date        NOT NULL,
  cost       numeric(12,2) CHECK (cost >= 0),
  contractor text        CHECK (length(contractor) <= 150),
  phone      text        CHECK (length(phone) <= 30),
  note       text        CHECK (length(note) <= 2000),
  version    integer     NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id)
);
CREATE INDEX property_maintenance_owner_idx ON property_maintenance (property_id, done_on);
CREATE TRIGGER property_maintenance_set_updated_at BEFORE UPDATE ON property_maintenance
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE property_utilities (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid        NOT NULL,
  property_id uuid NOT NULL,
  kind       text        NOT NULL CHECK (kind IN ('electricity', 'water', 'gas', 'internet', 'sewerage', 'management', 'assessment', 'quit_rent', 'other')),
  provider   text        CHECK (length(provider) <= 150),
  account_number text    CHECK (length(account_number) <= 60),
  amount     numeric(12,2) CHECK (amount >= 0),
  frequency  text        NOT NULL CHECK (frequency IN ('monthly', 'quarterly', 'half_yearly', 'yearly')),
  due_on     date,
  note       text        CHECK (length(note) <= 2000),
  version    integer     NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id)
);
CREATE INDEX property_utilities_owner_idx ON property_utilities (property_id, kind);
CREATE TRIGGER property_utilities_set_updated_at BEFORE UPDATE ON property_utilities
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT, INSERT, UPDATE ON properties, assets TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE ON property_owners, property_documents, property_photos,
  asset_documents, asset_photos TO iprfamily_vault;
GRANT SELECT, INSERT, UPDATE, DELETE ON property_valuations, asset_valuations,
  property_maintenance, property_utilities TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0011_property', 'Properties and the asset register');

COMMIT;

-- Patch:        0012_finances
-- Purpose:      Savings and investments with their balances, loans and regular commitments
--               with their payments, and the value of a vehicle today.
-- Affects:      creates tables savings, saving_documents, saving_balances, loans,
--               loan_documents, loan_payments, commitments, commitment_documents,
--               commitment_payments; adds the empty column vehicles.current_value
-- Depends on:   0004_family_members (family_members), 0005_documents (documents),
--               0010_vehicles (vehicles)

BEGIN;
SET LOCAL search_path = family_vault;

ALTER TABLE vehicles ADD COLUMN current_value numeric(12,2) CHECK (current_value >= 0);

CREATE TABLE savings (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL REFERENCES families (id),
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  kind          text        NOT NULL CHECK (kind IN ('savings', 'fixed_deposit', 'investment', 'retirement', 'gold', 'cash', 'other')),
  institution   text        CHECK (length(institution) <= 150),
  -- Only the end of an account number, so the whole number can never be stored.
  last_digits   text        CHECK (last_digits ~ '^[0-9]{4}$'),
  owner_id      uuid,
  grams         numeric(12,3) CHECK (grams >= 0),
  paid_in       numeric(14,2) CHECK (paid_in >= 0),
  matures_on    date,
  notes         text        CHECK (length(notes) <= 2000),
  created_by    uuid        REFERENCES users (id) ON DELETE SET NULL,
  version       integer     NOT NULL DEFAULT 1,
  archived_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, family_id),
  CONSTRAINT savings_owner_fkey FOREIGN KEY (owner_id, family_id) REFERENCES family_members (id, family_id)
);
CREATE INDEX savings_family_idx ON savings (family_id);
CREATE INDEX savings_owner_idx ON savings (owner_id);
CREATE TRIGGER savings_set_updated_at BEFORE UPDATE ON savings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE saving_documents (
  saving_id uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (saving_id, document_id),
  FOREIGN KEY (saving_id, family_id) REFERENCES savings (id, family_id),
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX saving_documents_document_idx ON saving_documents (document_id);

CREATE TABLE saving_balances (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  saving_id     uuid        NOT NULL,
  noted_on      date        NOT NULL,
  amount        numeric(14,2) NOT NULL CHECK (amount >= 0),
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (saving_id, family_id) REFERENCES savings (id, family_id)
);
CREATE INDEX saving_balances_owner_idx ON saving_balances (saving_id, noted_on);
CREATE TRIGGER saving_balances_set_updated_at BEFORE UPDATE ON saving_balances
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE loans (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL REFERENCES families (id),
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  kind          text        NOT NULL CHECK (kind IN ('personal', 'education', 'housing', 'vehicle', 'other')),
  lender        text        CHECK (length(lender) <= 150),
  reference     text        CHECK (length(reference) <= 60),
  borrower_id   uuid,
  amount        numeric(14,2) CHECK (amount >= 0),
  monthly       numeric(12,2) CHECK (monthly >= 0),
  interest_rate numeric(6,3) CHECK (interest_rate BETWEEN 0 AND 100),
  starts_on     date,
  ends_on       date,
  CHECK (ends_on >= starts_on),
  notes         text        CHECK (length(notes) <= 2000),
  created_by    uuid        REFERENCES users (id) ON DELETE SET NULL,
  version       integer     NOT NULL DEFAULT 1,
  archived_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, family_id),
  CONSTRAINT loans_borrower_fkey FOREIGN KEY (borrower_id, family_id) REFERENCES family_members (id, family_id)
);
CREATE INDEX loans_family_idx ON loans (family_id);
CREATE INDEX loans_borrower_idx ON loans (borrower_id);
CREATE TRIGGER loans_set_updated_at BEFORE UPDATE ON loans
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE loan_documents (
  loan_id uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (loan_id, document_id),
  FOREIGN KEY (loan_id, family_id) REFERENCES loans (id, family_id),
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX loan_documents_document_idx ON loan_documents (document_id);

CREATE TABLE loan_payments (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  loan_id     uuid        NOT NULL,
  paid_on       date        NOT NULL,
  amount        numeric(14,2) NOT NULL CHECK (amount >= 0),
  balance_after numeric(14,2) CHECK (balance_after >= 0),
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (loan_id, family_id) REFERENCES loans (id, family_id)
);
CREATE INDEX loan_payments_owner_idx ON loan_payments (loan_id, paid_on);
CREATE TRIGGER loan_payments_set_updated_at BEFORE UPDATE ON loan_payments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE commitments (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL REFERENCES families (id),
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  kind          text        NOT NULL CHECK (kind IN ('household', 'school', 'childcare', 'support', 'phone', 'transport', 'savings', 'donation', 'other')),
  payee         text        CHECK (length(payee) <= 150),
  payer_id      uuid,
  amount        numeric(14,2) NOT NULL CHECK (amount >= 0),
  frequency     text        NOT NULL CHECK (frequency IN ('monthly', 'quarterly', 'half_yearly', 'yearly')),
  next_on       date,
  ends_on       date,
  notes         text        CHECK (length(notes) <= 2000),
  created_by    uuid        REFERENCES users (id) ON DELETE SET NULL,
  version       integer     NOT NULL DEFAULT 1,
  archived_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, family_id),
  CONSTRAINT commitments_payer_fkey FOREIGN KEY (payer_id, family_id) REFERENCES family_members (id, family_id)
);
CREATE INDEX commitments_family_idx ON commitments (family_id);
CREATE INDEX commitments_payer_idx ON commitments (payer_id);
CREATE TRIGGER commitments_set_updated_at BEFORE UPDATE ON commitments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE commitment_documents (
  commitment_id uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (commitment_id, document_id),
  FOREIGN KEY (commitment_id, family_id) REFERENCES commitments (id, family_id),
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX commitment_documents_document_idx ON commitment_documents (document_id);

CREATE TABLE commitment_payments (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  commitment_id     uuid        NOT NULL,
  paid_on       date        NOT NULL,
  amount        numeric(14,2) NOT NULL CHECK (amount >= 0),
  next_on       date,
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (commitment_id, family_id) REFERENCES commitments (id, family_id)
);
CREATE INDEX commitment_payments_owner_idx ON commitment_payments (commitment_id, paid_on);
CREATE TRIGGER commitment_payments_set_updated_at BEFORE UPDATE ON commitment_payments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT, INSERT, UPDATE ON savings, loans, commitments TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE ON saving_documents, loan_documents, commitment_documents
  TO iprfamily_vault;
GRANT SELECT, INSERT, UPDATE, DELETE ON saving_balances, loan_payments, commitment_payments
  TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0012_finances', 'Savings, loans and commitments');

COMMIT;

-- Patch:        0013_contacts_emergency
-- Purpose:      A contacts directory, and emergency profiles with conditions, allergies
--               and medicines.
-- Affects:      creates tables contacts, contact_documents, emergency_profiles,
--               emergency_profile_documents, emergency_conditions, emergency_allergies,
--               emergency_medications. Changes no existing table.
-- Depends on:   0004_family_members (family_members), 0005_documents (documents)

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

-- Patch:        0014_calendar_reminders
-- Purpose:      Family events, also repeating ones, and what each person chose for their
--               reminders.
-- Affects:      creates tables calendar_events, calendar_event_members,
--               calendar_event_documents, reminder_settings, hidden_reminders.
--               Changes no existing table.
-- Depends on:   0003_user_management (users), 0004_family_members (family_members),
--               0005_documents (documents)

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

-- Patch:        0015_notes_household
-- Purpose:      Family notes, subscriptions, and for the inventory the condition and
--               maintenance of things.
-- Affects:      creates tables notes, note_members, note_documents, note_photos,
--               note_favourites, subscriptions, subscription_documents, asset_maintenance;
--               adds the empty column assets.condition
-- Depends on:   0003_user_management (users), 0004_family_members (family_members),
--               0005_documents (documents), 0007_gallery (media), 0011_property (assets)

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

-- Patch:        0016_username
-- Purpose:      Let people log in with a username. Existing accounts have none until the person
--               chooses one under My account; logging in with the email address keeps working.
-- Affects:      adds the empty column username to users. Changes and deletes no data.
-- Depends on:   0002_authentication (users)

BEGIN;
SET LOCAL search_path = family_vault;

-- Without "@", so a username can never be the email address of someone else.
ALTER TABLE users
  ADD COLUMN username text CHECK (username ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  ADD CONSTRAINT users_username_key UNIQUE (username);

INSERT INTO schema_patches (patch_name, description)
VALUES ('0016_username', 'Username for logging in');

COMMIT;
