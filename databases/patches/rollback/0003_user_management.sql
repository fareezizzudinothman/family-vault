-- Rollback for: 0003_user_management
-- DELETES families, roles, individual permissions, invitations and the whole audit log.
-- Accounts and passwords stay. Back up first.
-- Fails safely: if a later patch refers to families, PostgreSQL refuses and the
--               whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE audit_log, invitations, user_permissions;
ALTER TABLE users DROP CONSTRAINT users_id_family_key, DROP COLUMN family_id, DROP COLUMN role;
DROP TABLE families;
DELETE FROM schema_patches WHERE patch_name = '0003_user_management';

COMMIT;
