-- Patch:        0009_insurance
-- Purpose:      Insurance policies with insured people, documents, claims and payments.
-- Affects:      creates tables insurance_policies, insurance_insured, insurance_documents,
--               insurance_claims, insurance_payments
-- Depends on:   0004_family_members (family_members), 0005_documents (documents)
-- Rollback:     databases/patches/rollback/0009_insurance.sql
-- Run manually. The application never runs this file.

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE insurance_policies (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id       uuid        NOT NULL REFERENCES families (id),
  category        text        NOT NULL CHECK (category IN ('life', 'medical', 'critical_illness', 'accident', 'education', 'vehicle', 'home', 'travel', 'other')),
  provider        text        NOT NULL CHECK (length(provider) BETWEEN 1 AND 150),
  plan            text        CHECK (length(plan) <= 150),
  policy_number   text        CHECK (length(policy_number) <= 60),
  holder_id       uuid,
  coverage_amount numeric(14,2) CHECK (coverage_amount >= 0),
  premium_amount  numeric(12,2) CHECK (premium_amount >= 0),
  frequency       text        NOT NULL DEFAULT 'yearly' CHECK (frequency IN ('monthly', 'quarterly', 'half_yearly', 'yearly', 'single')),
  starts_on       date,
  expires_on      date,
  renews_on       date,
  agent_name      text        CHECK (length(agent_name) <= 150),
  agent_phone     text        CHECK (length(agent_phone) <= 30),
  agent_email     text        CHECK (length(agent_email) <= 254),
  notes           text        CHECK (length(notes) <= 2000),
  version         integer     NOT NULL DEFAULT 1,
  archived_at     timestamptz,
  created_by      uuid        NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT insurance_policies_id_family_key UNIQUE (id, family_id),
  CONSTRAINT insurance_policies_dates_check CHECK (expires_on >= starts_on),
  CONSTRAINT insurance_policies_holder_fkey FOREIGN KEY (holder_id, family_id) REFERENCES family_members (id, family_id),
  FOREIGN KEY (created_by, family_id) REFERENCES users (id, family_id)
);
COMMENT ON COLUMN insurance_policies.archived_at IS 'Ended or cancelled. Policies are never deleted, because old claims may still matter.';
CREATE INDEX insurance_policies_family_idx ON insurance_policies (family_id);
CREATE TRIGGER insurance_policies_set_updated_at BEFORE UPDATE ON insurance_policies
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE insurance_insured (
  policy_id uuid NOT NULL,
  member_id uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (policy_id, member_id),
  FOREIGN KEY (policy_id, family_id) REFERENCES insurance_policies (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id)
);
CREATE INDEX insurance_insured_member_idx ON insurance_insured (member_id);

CREATE TABLE insurance_documents (
  policy_id   uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (policy_id, document_id),
  FOREIGN KEY (policy_id, family_id) REFERENCES insurance_policies (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX insurance_documents_document_idx ON insurance_documents (document_id);

CREATE TABLE insurance_claims (
  id          uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid          NOT NULL,
  policy_id   uuid          NOT NULL,
  title       text          NOT NULL CHECK (length(title) BETWEEN 1 AND 150),
  status      text          NOT NULL CHECK (status IN ('submitted', 'approved', 'paid', 'rejected')),
  claimed_on  date          NOT NULL,
  amount      numeric(12,2) CHECK (amount >= 0),
  paid_amount numeric(12,2) CHECK (paid_amount >= 0),
  reference   text          CHECK (length(reference) <= 60),
  note        text          CHECK (length(note) <= 2000),
  version     integer       NOT NULL DEFAULT 1,
  created_at  timestamptz   NOT NULL DEFAULT now(),
  updated_at  timestamptz   NOT NULL DEFAULT now(),
  FOREIGN KEY (policy_id, family_id) REFERENCES insurance_policies (id, family_id)
);
CREATE INDEX insurance_claims_policy_idx ON insurance_claims (policy_id);
CREATE TRIGGER insurance_claims_set_updated_at BEFORE UPDATE ON insurance_claims
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE insurance_payments (
  id         uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid          NOT NULL,
  policy_id  uuid          NOT NULL,
  paid_on    date          NOT NULL,
  amount     numeric(12,2) NOT NULL CHECK (amount >= 0),
  reference  text          CHECK (length(reference) <= 60),
  note       text          CHECK (length(note) <= 2000),
  version    integer       NOT NULL DEFAULT 1,
  created_at timestamptz   NOT NULL DEFAULT now(),
  updated_at timestamptz   NOT NULL DEFAULT now(),
  FOREIGN KEY (policy_id, family_id) REFERENCES insurance_policies (id, family_id)
);
CREATE INDEX insurance_payments_policy_idx ON insurance_payments (policy_id);
CREATE TRIGGER insurance_payments_set_updated_at BEFORE UPDATE ON insurance_payments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT, INSERT, UPDATE ON insurance_policies TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE ON insurance_insured, insurance_documents TO iprfamily_vault;
GRANT SELECT, INSERT, UPDATE, DELETE ON insurance_claims, insurance_payments TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0009_insurance', 'Insurance policies, claims and payments');

COMMIT;
