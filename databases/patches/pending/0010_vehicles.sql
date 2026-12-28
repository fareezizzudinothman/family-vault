-- Patch:        0010_vehicles
-- Purpose:      Vehicles with road tax, service and repair history, workshops, loan and documents.
-- Affects:      creates tables vehicles, vehicle_documents, vehicle_maintenance,
--               vehicle_road_tax, vehicle_workshops
-- Depends on:   0004_family_members (family_members), 0005_documents (documents),
--               0009_insurance (insurance_policies)
-- Rollback:     databases/patches/rollback/0010_vehicles.sql
-- Run manually. The application never runs this file.

BEGIN;
SET LOCAL search_path = family_vault;

CREATE TABLE vehicles (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id            uuid        NOT NULL REFERENCES families (id),
  registration_number  text        NOT NULL CHECK (length(registration_number) BETWEEN 1 AND 20),
  type                 text        NOT NULL CHECK (type IN ('car', 'motorcycle', 'van', 'truck', 'bicycle', 'other')),
  brand                text        NOT NULL CHECK (length(brand) BETWEEN 1 AND 60),
  model                text        CHECK (length(model) <= 80),
  year                 integer     CHECK (year BETWEEN 1900 AND 2100),
  colour               text        CHECK (length(colour) <= 40),
  chassis_number       text        CHECK (length(chassis_number) <= 40),
  engine_number        text        CHECK (length(engine_number) <= 40),
  owner_id             uuid,
  purchased_on         date,
  purchase_price       numeric(12,2) CHECK (purchase_price >= 0),
  mileage              integer     CHECK (mileage >= 0),
  next_service_on      date,
  next_service_mileage integer     CHECK (next_service_mileage >= 0),
  policy_id            uuid,
  loan_lender          text        CHECK (length(loan_lender) <= 150),
  loan_reference       text        CHECK (length(loan_reference) <= 60),
  loan_amount          numeric(12,2) CHECK (loan_amount >= 0),
  loan_monthly         numeric(12,2) CHECK (loan_monthly >= 0),
  loan_starts_on       date,
  loan_ends_on         date,
  notes                text        CHECK (length(notes) <= 2000),
  version              integer     NOT NULL DEFAULT 1,
  archived_at          timestamptz,
  created_by           uuid        NOT NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT vehicles_id_family_key UNIQUE (id, family_id),
  CONSTRAINT vehicles_loan_dates_check CHECK (loan_ends_on >= loan_starts_on),
  CONSTRAINT vehicles_owner_fkey FOREIGN KEY (owner_id, family_id) REFERENCES family_members (id, family_id),
  CONSTRAINT vehicles_policy_fkey FOREIGN KEY (policy_id, family_id) REFERENCES insurance_policies (id, family_id),
  FOREIGN KEY (created_by, family_id) REFERENCES users (id, family_id)
);
COMMENT ON COLUMN vehicles.archived_at IS 'Sold or no longer used. Vehicles are never deleted, so their history stays.';
COMMENT ON COLUMN vehicles.next_service_on IS 'Used until the first service is recorded. After that the latest service says when the next one is.';
-- "WXY 1234" and "wxy1234" are the same plate. A sold vehicle does not block its plate.
CREATE UNIQUE INDEX vehicles_registration_key ON vehicles
  (family_id, upper(replace(registration_number, ' ', ''))) WHERE archived_at IS NULL;
CREATE INDEX vehicles_family_idx ON vehicles (family_id);
CREATE INDEX vehicles_owner_idx ON vehicles (owner_id);
CREATE INDEX vehicles_policy_idx ON vehicles (policy_id);
CREATE TRIGGER vehicles_set_updated_at BEFORE UPDATE ON vehicles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE vehicle_documents (
  vehicle_id  uuid NOT NULL,
  document_id uuid NOT NULL,
  family_id   uuid NOT NULL,
  PRIMARY KEY (vehicle_id, document_id),
  FOREIGN KEY (vehicle_id, family_id) REFERENCES vehicles (id, family_id) ON DELETE CASCADE,
  FOREIGN KEY (document_id, family_id) REFERENCES documents (id, family_id) ON DELETE CASCADE
);
CREATE INDEX vehicle_documents_document_idx ON vehicle_documents (document_id);

CREATE TABLE vehicle_maintenance (
  id           uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id    uuid          NOT NULL,
  vehicle_id   uuid          NOT NULL,
  kind         text          NOT NULL CHECK (kind IN ('service', 'repair', 'tyres', 'inspection', 'other')),
  title        text          NOT NULL CHECK (length(title) BETWEEN 1 AND 150),
  done_on      date          NOT NULL,
  mileage      integer       CHECK (mileage >= 0),
  cost         numeric(12,2) CHECK (cost >= 0),
  workshop     text          CHECK (length(workshop) <= 150),
  next_on      date,
  next_mileage integer       CHECK (next_mileage >= 0),
  note         text          CHECK (length(note) <= 2000),
  version      integer       NOT NULL DEFAULT 1,
  created_at   timestamptz   NOT NULL DEFAULT now(),
  updated_at   timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT vehicle_maintenance_next_check CHECK (kind = 'service' OR (next_on IS NULL AND next_mileage IS NULL)),
  FOREIGN KEY (vehicle_id, family_id) REFERENCES vehicles (id, family_id)
);
CREATE INDEX vehicle_maintenance_vehicle_idx ON vehicle_maintenance (vehicle_id, done_on);
CREATE TRIGGER vehicle_maintenance_set_updated_at BEFORE UPDATE ON vehicle_maintenance
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE vehicle_road_tax (
  id         uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid          NOT NULL,
  vehicle_id uuid          NOT NULL,
  expires_on date          NOT NULL,
  paid_on    date,
  amount     numeric(12,2) CHECK (amount >= 0),
  reference  text          CHECK (length(reference) <= 60),
  note       text          CHECK (length(note) <= 2000),
  version    integer       NOT NULL DEFAULT 1,
  created_at timestamptz   NOT NULL DEFAULT now(),
  updated_at timestamptz   NOT NULL DEFAULT now(),
  FOREIGN KEY (vehicle_id, family_id) REFERENCES vehicles (id, family_id)
);
CREATE INDEX vehicle_road_tax_vehicle_idx ON vehicle_road_tax (vehicle_id, expires_on);
CREATE TRIGGER vehicle_road_tax_set_updated_at BEFORE UPDATE ON vehicle_road_tax
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE vehicle_workshops (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  uuid        NOT NULL,
  vehicle_id uuid        NOT NULL,
  name       text        NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
  phone      text        CHECK (length(phone) <= 30),
  address    text        CHECK (length(address) <= 300),
  note       text        CHECK (length(note) <= 2000),
  version    integer     NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (vehicle_id, family_id) REFERENCES vehicles (id, family_id)
);
CREATE INDEX vehicle_workshops_vehicle_idx ON vehicle_workshops (vehicle_id);
CREATE TRIGGER vehicle_workshops_set_updated_at BEFORE UPDATE ON vehicle_workshops
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT, INSERT, UPDATE ON vehicles TO iprfamily_vault;
GRANT SELECT, INSERT, DELETE ON vehicle_documents TO iprfamily_vault;
GRANT SELECT, INSERT, UPDATE, DELETE ON vehicle_maintenance, vehicle_road_tax, vehicle_workshops TO iprfamily_vault;

INSERT INTO schema_patches (patch_name, description)
VALUES ('0010_vehicles', 'Vehicles, road tax, maintenance and workshops');

COMMIT;
