-- Rollback for: 0006_system_settings
-- Deletes all settings; the app then uses its defaults and STORAGE_ROOT from .env.
-- If files were moved in the app, set STORAGE_ROOT to the new folder first. See it with:
--   SELECT storage_root FROM family_vault.system_settings;

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE system_settings;
DELETE FROM schema_patches WHERE patch_name = '0006_system_settings';

COMMIT;
