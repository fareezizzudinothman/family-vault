-- Rollback for: 0012_finances
-- DELETES ALL SAVINGS, LOANS AND COMMITMENTS WITH THEIR BALANCES AND PAYMENTS, AND THE
--               CURRENT VALUE OF EVERY VEHICLE. Linked documents stay, and so do vehicles
--               and properties with their own loans. Back up first.
-- Fails safely: if a later patch refers to these tables, PostgreSQL refuses and the
--               whole rollback is cancelled. Roll back later patches first.

BEGIN;
SET LOCAL search_path = family_vault;

DROP TABLE commitment_payments, commitment_documents, commitments, loan_payments,
  loan_documents, loans, saving_balances, saving_documents, savings;
ALTER TABLE vehicles DROP COLUMN current_value;
DELETE FROM schema_patches WHERE patch_name = '0012_finances';

COMMIT;
