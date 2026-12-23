-- Reference copy of the current structure. Do not run: use databases/patches.
-- Schema: family_vault. Introduced by 0001_core_foundation.

CREATE TABLE schema_patches (
  patch_name  text        PRIMARY KEY CHECK (patch_name ~ '^[0-9]{4}_[a-z0-9_]+$'),
  description text        NOT NULL,
  applied_at  timestamptz NOT NULL DEFAULT now(),
  applied_by  text        NOT NULL DEFAULT current_user
);

-- set_updated_at(): BEFORE UPDATE trigger function that sets NEW.updated_at = now().
