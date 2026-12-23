-- Reference copy of the current structure. Do not run: use databases/patches.
-- Schema: family_vault. Introduced by 0006_system_settings.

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
