-- Patch:        0002_authentication
-- Purpose:      User accounts, login sessions, password recovery, login
--               throttling and optional two-step login (TOTP).
-- Affects:      creates tables users, sessions, password_reset_tokens,
--               login_attempts, user_totp, user_recovery_codes
-- Depends on:   0001_core_foundation (schema_patches, set_updated_at)
-- Rollback:     databases/patches/rollback/0002_authentication.sql
-- Run manually. The application never runs this file.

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
