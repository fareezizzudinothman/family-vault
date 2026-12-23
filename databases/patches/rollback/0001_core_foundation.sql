-- Rollback for: 0001_core_foundation
-- Deletes:      the patch ledger and set_updated_at(). No family data.
-- Fails safely: if a later patch still uses set_updated_at(), PostgreSQL refuses
--               and the whole rollback is cancelled. Roll back later patches first.

BEGIN;

DROP FUNCTION set_updated_at();
DROP TABLE schema_patches;
REVOKE USAGE ON SCHEMA public FROM family_vault_app;

COMMIT;
