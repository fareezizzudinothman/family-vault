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
