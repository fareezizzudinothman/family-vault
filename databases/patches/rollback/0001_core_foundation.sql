-- Rollback for: 0001_core_foundation
-- Deletes:      the patch ledger, set_updated_at() and the empty schema. No family data.
-- Fails safely: if a later patch still uses set_updated_at(), PostgreSQL refuses
--               and the whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP FUNCTION set_updated_at();
DROP TABLE schema_patches;
-- Refuses if anything else is still in the schema.
DROP SCHEMA family_vault;

COMMIT;
