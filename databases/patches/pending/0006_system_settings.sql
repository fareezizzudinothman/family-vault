-- Patch:        0006_system_settings
-- Purpose:      Settings an administrator can change in the app.
-- Affects:      creates table system_settings with its only row
-- Depends on:   0001_core_foundation (set_updated_at)
-- Rollback:     databases/patches/rollback/0006_system_settings.sql
-- Run manually. The application never runs this file.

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
