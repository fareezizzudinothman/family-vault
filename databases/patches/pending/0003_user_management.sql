-- Patch:        0003_user_management
-- Purpose:      Families, roles, individual permissions, invitations, audit log.
-- Affects:      creates tables families, user_permissions, invitations, audit_log
--               adds columns family_id and role to users
-- Existing data: accounts created before this patch are placed in one family called
--               "My Family". The oldest active account becomes Super Admin and the
--               others Adult Member. Nothing is deleted.
-- Depends on:   0002_authentication (users)
-- Rollback:     databases/patches/rollback/0003_user_management.sql
-- Run manually. The application never runs this file.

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
