-- Rollback for: 0005_documents
-- DELETES ALL DOCUMENT RECORDS. The files stay in storage/documents, but without these
-- records their names, categories and owners are lost. Back up first.
-- Fails safely: if a later patch refers to documents, PostgreSQL refuses and the
--               whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE uploads, document_members, document_tags, document_versions, documents;
DELETE FROM schema_patches WHERE patch_name = '0005_documents';

COMMIT;
