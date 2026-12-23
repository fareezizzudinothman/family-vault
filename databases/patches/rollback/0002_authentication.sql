-- Rollback for: 0002_authentication
-- DELETES ALL USER ACCOUNTS, sessions and two-step login settings. Back up first.
-- Fails safely: if a later patch refers to users, PostgreSQL refuses and the
--               whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE user_recovery_codes, user_totp, login_attempts, password_reset_tokens, sessions, users;
DELETE FROM schema_patches WHERE patch_name = '0002_authentication';

COMMIT;
