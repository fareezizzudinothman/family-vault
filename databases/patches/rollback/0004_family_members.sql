-- Rollback for: 0004_family_members
-- DELETES EVERY FAMILY MEMBER PROFILE with contacts, identification, relationships
-- and timeline. Photo files stay in storage/profiles. Back up first.
-- Fails safely: if a later patch refers to family_members, PostgreSQL refuses and the
--               whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE member_events, member_relationships, member_identifications, member_emergency_contacts,
  member_addresses, member_phones, family_members;
DELETE FROM schema_patches WHERE patch_name = '0004_family_members';

COMMIT;
