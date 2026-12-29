-- Rollback for: 0015_notes_household
-- DELETES ALL NOTES AND SUBSCRIPTIONS, AND THE CONDITION AND MAINTENANCE OF ASSETS. The assets
--               themselves, linked documents, photos and family members stay. Back up first.
-- Fails safely: if a later patch refers to these tables, PostgreSQL refuses and the
--               whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE asset_maintenance, subscription_documents, subscriptions, note_favourites,
  note_photos, note_documents, note_members, notes;
ALTER TABLE assets DROP COLUMN condition;
DELETE FROM schema_patches WHERE patch_name = '0015_notes_household';

COMMIT;
