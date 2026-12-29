-- Reference copy of the current structure. Do not run: use databases/patches.
-- Schema: family_vault. Introduced by 0015_notes_household.

CREATE TABLE subscriptions (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid        NOT NULL REFERENCES families (id),
  name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  provider      text        CHECK (length(provider) <= 150),
  kind          text        NOT NULL CHECK (kind IN ('streaming', 'music', 'software', 'storage', 'news', 'games', 'membership', 'other')),
  payer_id      uuid,
  amount        numeric(14,2) NOT NULL CHECK (amount >= 0),
  frequency     text        NOT NULL CHECK (frequency IN ('monthly', 'quarterly', 'half_yearly', 'yearly')),
  started_on    date,
  renews_on     date,
  ends_on       date,
  notes         text        CHECK (length(notes) <= 2000),
  created_by    uuid        REFERENCES users (id) ON DELETE SET NULL,
  version       integer     NOT NULL DEFAULT 1,
  archived_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, family_id),
  CONSTRAINT subscriptions_payer_fkey FOREIGN KEY (payer_id, family_id) REFERENCES family_members (id, family_id)
);
COMMENT ON COLUMN subscriptions.renews_on IS 'One known renewal. Later ones are counted from it.';
COMMENT ON COLUMN subscriptions.ends_on IS 'The last day after it was cancelled.';
CREATE INDEX subscriptions_family_idx ON subscriptions (family_id);
CREATE INDEX subscriptions_payer_idx ON subscriptions (payer_id);
CREATE TRIGGER subscriptions_set_updated_at BEFORE UPDATE ON subscriptions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE subscription_documents (
  subscription_id uuid NOT NULL,
  document_id     uuid NOT NULL,
  family_id       uuid NOT NULL,
  PRIMARY KEY (subscription_id, document_id),
  FOREIGN KEY (subscription_id, family_id) REFERENCES subscriptions (id, family_id),
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX subscription_documents_document_idx ON subscription_documents (document_id);

GRANT SELECT, INSERT, UPDATE ON subscriptions TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE ON subscription_documents TO iprfamily_vault;
