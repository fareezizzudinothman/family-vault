-- Rollback for: 0011_property
-- DELETES ALL PROPERTIES AND ASSETS WITH THEIR OWNERS, BILLS, MAINTENANCE AND VALUATIONS.
--               Linked documents, photos and insurance policies stay. Back up first.
-- Fails safely: if a later patch refers to these tables, PostgreSQL refuses and the
--               whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE property_utilities, property_maintenance, asset_valuations, property_valuations,
  asset_photos, asset_documents, property_photos, property_documents, assets, property_owners,
  properties;
DELETE FROM schema_patches WHERE patch_name = '0011_property';

COMMIT;
