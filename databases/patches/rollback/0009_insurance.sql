-- Rollback for: 0009_insurance
-- DELETES ALL INSURANCE POLICIES, CLAIMS AND PAYMENTS. Linked documents stay. Back up first.
-- Fails safely: if a later patch refers to these tables, PostgreSQL refuses and the
--               whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE insurance_payments, insurance_claims, insurance_documents, insurance_insured,
  insurance_policies;
DELETE FROM schema_patches WHERE patch_name = '0009_insurance';

COMMIT;
