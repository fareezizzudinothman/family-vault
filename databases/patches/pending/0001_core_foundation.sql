-- Patch:        0001_core_foundation
-- Purpose:      Record which patches were applied, and provide the shared
--               updated_at trigger function that later tables will use.
-- Affects:      creates schema family_vault, in it: creates table schema_patches, creates function set_updated_at()
-- Depends on:   role iprfamily_vault (created with the database, see DATABASE.md)
-- Rollback:     databases/patches/rollback/0001_core_foundation.sql
-- Run manually. The application never runs this file.

BEGIN;

CREATE SCHEMA family_vault;
SET LOCAL search_path = family_vault;

CREATE TABLE schema_patches (
  patch_name  text        PRIMARY KEY CHECK (patch_name ~ '^[0-9]{4}_[a-z0-9_]+$'),
  description text        NOT NULL,
  applied_at  timestamptz NOT NULL DEFAULT now(),
  applied_by  text        NOT NULL DEFAULT current_user
);

COMMENT ON TABLE schema_patches IS 'Manually applied SQL patches. Written by the patches, read-only to the application.';

CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION set_updated_at() IS 'BEFORE UPDATE trigger: keeps updated_at current.';

-- The application may use the schema but not create objects in it.
GRANT USAGE ON SCHEMA family_vault TO iprfamily_vault;
GRANT SELECT ON schema_patches TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0001_core_foundation', 'Patch ledger and shared updated_at trigger function');

COMMIT;
