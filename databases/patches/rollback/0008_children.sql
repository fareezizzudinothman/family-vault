-- Rollback for: 0008_children
-- DELETES ALL RECORDS ABOUT CHILDREN, including vaccinations and medical records.
-- Family member profiles and photos stay. Back up first.
-- Fails safely: if a later patch refers to these tables, PostgreSQL refuses and the
--               whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE child_growth, child_vaccinations, child_allergies, child_medications,
  child_medical_records, child_doctors, child_schools, child_school_fees, child_milestones, children;
DELETE FROM schema_patches WHERE patch_name = '0008_children';

COMMIT;
