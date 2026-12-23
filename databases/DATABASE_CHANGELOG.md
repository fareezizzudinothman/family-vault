# Database Changelog

Newest first. "Applied" refers to the owner's development database.

## 0001_core_foundation (Phase 01)

- Status: **pending**, not yet applied by the owner.
- Creates `schema_patches`, a record of applied patches. The app can read it but not change it.
- Creates `set_updated_at()`, a trigger function later tables will use.
- Allows `family_vault_app` to use the `public` schema.
- Depends on: the `family_vault_app` role.
- Rollback: removes both objects. No family data is affected.
- Tested: applied, re-applied (refused) and rolled back in temporary databases.
- The Phase 01 app works without it. Later patches will need it.
