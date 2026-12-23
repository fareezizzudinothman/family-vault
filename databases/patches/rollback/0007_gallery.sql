-- Rollback for: 0007_gallery
-- DELETES ALL PHOTO, VIDEO AND ALBUM RECORDS. The files stay in storage/media, but their
-- names, dates, captions and owners are lost. Back up first.
-- Fails safely: if a later patch refers to these tables, PostgreSQL refuses and the
--               whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE media_favourites, media_members, media_tags, album_media, albums, media;
DELETE FROM schema_patches WHERE patch_name = '0007_gallery';

COMMIT;
