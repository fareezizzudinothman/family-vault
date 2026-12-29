-- Patch:        0012_finances
-- Purpose:      Savings and investments with their balances, loans and regular commitments
--               with their payments, and the value of a vehicle today.
-- Affects:      creates tables savings, saving_documents, saving_balances, loans,
--               loan_documents, loan_payments, commitments, commitment_documents,
--               commitment_payments; adds the empty column vehicles.current_value
-- Depends on:   0004_family_members (family_members), 0005_documents (documents),
--               0010_vehicles (vehicles)
-- Rollback:     databases/patches/rollback/0012_finances.sql
-- Run manually. The application never runs this file.

BEGIN;
SET LOCAL search_path = family_vault;

ALTER TABLE vehicles ADD COLUMN current_value numeric(12,2) CHECK (current_value >= 0);

CREATE TABLE savings (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL REFERENCES families (id),
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  kind          text        NOT NULL CHECK (kind IN ('savings', 'fixed_deposit', 'investment', 'retirement', 'gold', 'cash', 'other')),
  institution   text        CHECK (length(institution) <= 150),
  -- Only the end of an account number, so the whole number can never be stored.
  last_digits   text        CHECK (last_digits ~ '^[0-9]{4}$'),
  owner_id      uuid,
  grams         numeric(12,3) CHECK (grams >= 0),
  paid_in       numeric(14,2) CHECK (paid_in >= 0),
  matures_on    date,
  notes         text        CHECK (length(notes) <= 2000),
  created_by    uuid        REFERENCES users (id) ON DELETE SET NULL,
  version       integer     NOT NULL DEFAULT 1,
  archived_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, family_id),
  CONSTRAINT savings_owner_fkey FOREIGN KEY (owner_id, family_id) REFERENCES family_members (id, family_id)
);
CREATE INDEX savings_family_idx ON savings (family_id);
CREATE INDEX savings_owner_idx ON savings (owner_id);
CREATE TRIGGER savings_set_updated_at BEFORE UPDATE ON savings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE saving_documents (
  saving_id uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (saving_id, document_id),
  FOREIGN KEY (saving_id, family_id) REFERENCES savings (id, family_id),
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX saving_documents_document_idx ON saving_documents (document_id);

CREATE TABLE saving_balances (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  saving_id     uuid        NOT NULL,
  noted_on      date        NOT NULL,
  amount        numeric(14,2) NOT NULL CHECK (amount >= 0),
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (saving_id, family_id) REFERENCES savings (id, family_id)
);
CREATE INDEX saving_balances_owner_idx ON saving_balances (saving_id, noted_on);
CREATE TRIGGER saving_balances_set_updated_at BEFORE UPDATE ON saving_balances
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE loans (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL REFERENCES families (id),
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  kind          text        NOT NULL CHECK (kind IN ('personal', 'education', 'housing', 'vehicle', 'other')),
  lender        text        CHECK (length(lender) <= 150),
  reference     text        CHECK (length(reference) <= 60),
  borrower_id   uuid,
  amount        numeric(14,2) CHECK (amount >= 0),
  monthly       numeric(12,2) CHECK (monthly >= 0),
  interest_rate numeric(6,3) CHECK (interest_rate BETWEEN 0 AND 100),
  starts_on     date,
  ends_on       date,
  CHECK (ends_on >= starts_on),
  notes         text        CHECK (length(notes) <= 2000),
  created_by    uuid        REFERENCES users (id) ON DELETE SET NULL,
  version       integer     NOT NULL DEFAULT 1,
  archived_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, family_id),
  CONSTRAINT loans_borrower_fkey FOREIGN KEY (borrower_id, family_id) REFERENCES family_members (id, family_id)
);
CREATE INDEX loans_family_idx ON loans (family_id);
CREATE INDEX loans_borrower_idx ON loans (borrower_id);
CREATE TRIGGER loans_set_updated_at BEFORE UPDATE ON loans
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE loan_documents (
  loan_id uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (loan_id, document_id),
  FOREIGN KEY (loan_id, family_id) REFERENCES loans (id, family_id),
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX loan_documents_document_idx ON loan_documents (document_id);

CREATE TABLE loan_payments (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  loan_id     uuid        NOT NULL,
  paid_on       date        NOT NULL,
  amount        numeric(14,2) NOT NULL CHECK (amount >= 0),
  balance_after numeric(14,2) CHECK (balance_after >= 0),
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (loan_id, family_id) REFERENCES loans (id, family_id)
);
CREATE INDEX loan_payments_owner_idx ON loan_payments (loan_id, paid_on);
CREATE TRIGGER loan_payments_set_updated_at BEFORE UPDATE ON loan_payments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE commitments (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL REFERENCES families (id),
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  kind          text        NOT NULL CHECK (kind IN ('household', 'school', 'childcare', 'support', 'phone', 'transport', 'savings', 'donation', 'other')),
  payee         text        CHECK (length(payee) <= 150),
  payer_id      uuid,
  amount        numeric(14,2) NOT NULL CHECK (amount >= 0),
  frequency     text        NOT NULL CHECK (frequency IN ('monthly', 'quarterly', 'half_yearly', 'yearly')),
  next_on       date,
  ends_on       date,
  notes         text        CHECK (length(notes) <= 2000),
  created_by    uuid        REFERENCES users (id) ON DELETE SET NULL,
  version       integer     NOT NULL DEFAULT 1,
  archived_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, family_id),
  CONSTRAINT commitments_payer_fkey FOREIGN KEY (payer_id, family_id) REFERENCES family_members (id, family_id)
);
CREATE INDEX commitments_family_idx ON commitments (family_id);
CREATE INDEX commitments_payer_idx ON commitments (payer_id);
CREATE TRIGGER commitments_set_updated_at BEFORE UPDATE ON commitments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE commitment_documents (
  commitment_id uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (commitment_id, document_id),
  FOREIGN KEY (commitment_id, family_id) REFERENCES commitments (id, family_id),
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX commitment_documents_document_idx ON commitment_documents (document_id);

CREATE TABLE commitment_payments (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL,
  commitment_id     uuid        NOT NULL,
  paid_on       date        NOT NULL,
  amount        numeric(14,2) NOT NULL CHECK (amount >= 0),
  next_on       date,
  note          text        CHECK (length(note) <= 2000),
  version       integer     NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (commitment_id, family_id) REFERENCES commitments (id, family_id)
);
CREATE INDEX commitment_payments_owner_idx ON commitment_payments (commitment_id, paid_on);
CREATE TRIGGER commitment_payments_set_updated_at BEFORE UPDATE ON commitment_payments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT, INSERT, UPDATE ON savings, loans, commitments TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE ON saving_documents, loan_documents, commitment_documents
  TO iprfamily_vault;
GRANT SELECT, INSERT, UPDATE, DELETE ON saving_balances, loan_payments, commitment_payments
  TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0012_finances', 'Savings, loans and commitments');

COMMIT;
