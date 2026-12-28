-- Rollback for: 0010_vehicles
-- DELETES ALL VEHICLES WITH THEIR HISTORY, ROAD TAX, WORKSHOPS AND LOANS. Linked documents
--               and insurance policies stay. Back up first.
-- Fails safely: if a later patch refers to these tables, PostgreSQL refuses and the
--               whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE vehicle_workshops, vehicle_road_tax, vehicle_maintenance, vehicle_documents, vehicles;
DELETE FROM schema_patches WHERE patch_name = '0010_vehicles';

COMMIT;
