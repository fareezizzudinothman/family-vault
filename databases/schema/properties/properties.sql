-- Reference copy of the current structure. Do not run: use databases/patches.
-- Schema: family_vault. Introduced by 0011_property; assets.condition and
-- asset_maintenance by 0015_notes_household.

CREATE TABLE properties (
  id             uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id      uuid          NOT NULL REFERENCES families (id),
  name           text          NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  type           text          NOT NULL CHECK (type IN ('house', 'apartment', 'land', 'commercial', 'other')),
  usage          text          NOT NULL CHECK (usage IN ('home', 'rented_out', 'rented', 'empty', 'other')),
  address        text          CHECK (length(address) <= 500),
  size           text          CHECK (length(size) <= 60),
  title_number   text          CHECK (length(title_number) <= 60),
  tenure         text          CHECK (tenure IN ('freehold', 'leasehold')),
  lease_ends_on  date,
  purchased_on   date,
  purchase_price numeric(14,2) CHECK (purchase_price >= 0),
  policy_id      uuid,
  rent_monthly   numeric(12,2) CHECK (rent_monthly >= 0),
  rent_contact   text          CHECK (length(rent_contact) <= 150),
  rent_phone     text          CHECK (length(rent_phone) <= 30),
  rent_starts_on date,
  rent_ends_on   date,
  loan_lender    text          CHECK (length(loan_lender) <= 150),
  loan_reference text          CHECK (length(loan_reference) <= 60),
  loan_amount    numeric(14,2) CHECK (loan_amount >= 0),
  loan_monthly   numeric(12,2) CHECK (loan_monthly >= 0),
  loan_starts_on date,
  loan_ends_on   date,
  notes          text          CHECK (length(notes) <= 2000),
  version        integer       NOT NULL DEFAULT 1,
  archived_at    timestamptz,
  created_by     uuid          NOT NULL,
  created_at     timestamptz   NOT NULL DEFAULT now(),
  updated_at     timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT properties_id_family_key UNIQUE (id, family_id),
  CONSTRAINT properties_rent_dates_check CHECK (rent_ends_on >= rent_starts_on),
  CONSTRAINT properties_loan_dates_check CHECK (loan_ends_on >= loan_starts_on),
  CONSTRAINT properties_policy_fkey FOREIGN KEY (policy_id, family_id) REFERENCES insurance_policies (id, family_id),
  FOREIGN KEY (created_by, family_id) REFERENCES users (id, family_id)
);
COMMENT ON COLUMN properties.usage IS '"rented" means that the family is the tenant, so the property is not theirs.';
COMMENT ON COLUMN properties.archived_at IS 'Sold or given up. Properties are never deleted, so their history stays.';
CREATE INDEX properties_family_idx ON properties (family_id);
CREATE INDEX properties_policy_idx ON properties (policy_id);
CREATE TRIGGER properties_set_updated_at BEFORE UPDATE ON properties
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE property_owners (
  property_id uuid         NOT NULL,
  member_id   uuid         NOT NULL,
  family_id   uuid         NOT NULL,
  share       numeric(5,2) CHECK (share > 0 AND share <= 100),
  PRIMARY KEY (property_id, member_id),
  FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id) ON DELETE CASCADE,
  CONSTRAINT property_owners_member_fkey FOREIGN KEY (member_id, family_id) REFERENCES family_members (id, family_id)
);
COMMENT ON COLUMN property_owners.share IS 'In percent. NULL when it is not known.';
CREATE INDEX property_owners_member_idx ON property_owners (member_id);

CREATE TABLE assets (
  id                uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id         uuid          NOT NULL REFERENCES families (id),
  name              text          NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  category          text          NOT NULL CHECK (category IN ('jewellery', 'electronics', 'appliance', 'furniture', 'collectible', 'equipment', 'other')),
  brand             text          CHECK (length(brand) <= 60),
  model             text          CHECK (length(model) <= 80),
  serial_number     text          CHECK (length(serial_number) <= 80),
  owner_id          uuid,
  property_id       uuid,
  place             text          CHECK (length(place) <= 150),
  purchased_on      date,
  purchase_price    numeric(12,2) CHECK (purchase_price >= 0),
  seller            text          CHECK (length(seller) <= 150),
  warranty_until    date,
  warranty_contact  text          CHECK (length(warranty_contact) <= 200),
  condition         text          CHECK (condition IN ('new', 'good', 'worn', 'broken')),
  notes             text          CHECK (length(notes) <= 2000),
  version           integer       NOT NULL DEFAULT 1,
  archived_at       timestamptz,
  created_by        uuid          NOT NULL,
  created_at        timestamptz   NOT NULL DEFAULT now(),
  updated_at        timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT assets_id_family_key UNIQUE (id, family_id),
  CONSTRAINT assets_owner_fkey FOREIGN KEY (owner_id, family_id) REFERENCES family_members (id, family_id),
  CONSTRAINT assets_property_fkey FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id),
  FOREIGN KEY (created_by, family_id) REFERENCES users (id, family_id)
);
COMMENT ON COLUMN assets.place IS 'Where in the property, such as "Living room".';
COMMENT ON COLUMN assets.archived_at IS 'Sold, given away or lost.';
CREATE INDEX assets_family_idx ON assets (family_id);
CREATE INDEX assets_owner_idx ON assets (owner_id);
CREATE INDEX assets_property_idx ON assets (property_id);
CREATE TRIGGER assets_set_updated_at BEFORE UPDATE ON assets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE property_documents (
  property_id uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (property_id, document_id),
  FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX property_documents_document_idx ON property_documents (document_id);

CREATE TABLE property_photos (
  property_id uuid NOT NULL,
  media_id uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (property_id, media_id),
  FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (media_id, family_id) REFERENCES media (id, family_id) ON DELETE CASCADE
);
CREATE INDEX property_photos_media_idx ON property_photos (media_id);

CREATE TABLE asset_documents (
  asset_id uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (asset_id, document_id),
  FOREIGN KEY (asset_id, family_id) REFERENCES assets (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX asset_documents_document_idx ON asset_documents (document_id);

CREATE TABLE asset_photos (
  asset_id uuid NOT NULL,
  media_id uuid NOT NULL,
  family_id uuid NOT NULL,
  PRIMARY KEY (asset_id, media_id),
  FOREIGN KEY (asset_id, family_id) REFERENCES assets (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (media_id, family_id) REFERENCES media (id, family_id) ON DELETE CASCADE
);
CREATE INDEX asset_photos_media_idx ON asset_photos (media_id);

CREATE TABLE property_valuations (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid        NOT NULL,
  property_id uuid NOT NULL,
  valued_on  date        NOT NULL,
  amount     numeric(14,2) NOT NULL CHECK (amount >= 0),
  source     text        CHECK (length(source) <= 150),
  note       text        CHECK (length(note) <= 2000),
  version    integer     NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id)
);
CREATE INDEX property_valuations_owner_idx ON property_valuations (property_id, valued_on);
CREATE TRIGGER property_valuations_set_updated_at BEFORE UPDATE ON property_valuations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE asset_valuations (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid        NOT NULL,
  asset_id uuid NOT NULL,
  valued_on  date        NOT NULL,
  amount     numeric(14,2) NOT NULL CHECK (amount >= 0),
  source     text        CHECK (length(source) <= 150),
  note       text        CHECK (length(note) <= 2000),
  version    integer     NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (asset_id, family_id) REFERENCES assets (id, family_id)
);
CREATE INDEX asset_valuations_owner_idx ON asset_valuations (asset_id, valued_on);
CREATE TRIGGER asset_valuations_set_updated_at BEFORE UPDATE ON asset_valuations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE property_maintenance (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid        NOT NULL,
  property_id uuid NOT NULL,
  title      text        NOT NULL CHECK (length(title) BETWEEN 1 AND 150),
  done_on    date        NOT NULL,
  cost       numeric(12,2) CHECK (cost >= 0),
  contractor text        CHECK (length(contractor) <= 150),
  phone      text        CHECK (length(phone) <= 30),
  note       text        CHECK (length(note) <= 2000),
  version    integer     NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id)
);
CREATE INDEX property_maintenance_owner_idx ON property_maintenance (property_id, done_on);
CREATE TRIGGER property_maintenance_set_updated_at BEFORE UPDATE ON property_maintenance
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE property_utilities (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid        NOT NULL,
  property_id uuid NOT NULL,
  kind       text        NOT NULL CHECK (kind IN ('electricity', 'water', 'gas', 'internet', 'sewerage', 'management', 'assessment', 'quit_rent', 'other')),
  provider   text        CHECK (length(provider) <= 150),
  account_number text    CHECK (length(account_number) <= 60),
  amount     numeric(12,2) CHECK (amount >= 0),
  frequency  text        NOT NULL CHECK (frequency IN ('monthly', 'quarterly', 'half_yearly', 'yearly')),
  due_on     date,
  note       text        CHECK (length(note) <= 2000),
  version    integer     NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (property_id, family_id) REFERENCES properties (id, family_id)
);
CREATE INDEX property_utilities_owner_idx ON property_utilities (property_id, kind);
CREATE TRIGGER property_utilities_set_updated_at BEFORE UPDATE ON property_utilities
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE asset_maintenance (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid        NOT NULL,
  asset_id   uuid        NOT NULL,
  title      text        NOT NULL CHECK (length(title) BETWEEN 1 AND 150),
  done_on    date        NOT NULL,
  cost       numeric(12,2) CHECK (cost >= 0),
  contractor text        CHECK (length(contractor) <= 150),
  phone      text        CHECK (length(phone) <= 30),
  note       text        CHECK (length(note) <= 2000),
  version    integer     NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (asset_id, family_id) REFERENCES assets (id, family_id)
);
CREATE INDEX asset_maintenance_owner_idx ON asset_maintenance (asset_id, done_on);
CREATE TRIGGER asset_maintenance_set_updated_at BEFORE UPDATE ON asset_maintenance
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT, INSERT, UPDATE ON properties, assets TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE ON property_owners, property_documents, property_photos,
  asset_documents, asset_photos TO iprfamily_vault;
GRANT SELECT, INSERT, UPDATE, DELETE ON property_valuations, asset_valuations,
  property_maintenance, property_utilities, asset_maintenance TO iprfamily_vault;
