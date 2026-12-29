-- Rollback for: 0013_contacts_emergency
-- DELETES ALL CONTACTS, AND ALL EMERGENCY PROFILES WITH THEIR CONDITIONS, ALLERGIES AND
--               MEDICINES. Family members, their emergency contacts, and linked documents
--               stay. Back up first.
-- Fails safely: if a later patch refers to these tables, PostgreSQL refuses and the
--               whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE emergency_medications, emergency_allergies, emergency_conditions,
  emergency_profile_documents, emergency_profiles, contact_documents, contacts;
DELETE FROM schema_patches WHERE patch_name = '0013_contacts_emergency';

COMMIT;
