# Database Changelog

Newest first. "Applied" refers to the owner's development database.

## 0002_authentication (Phase 02)

- Status: **pending**, not yet applied by the owner.
- Creates `users`, `sessions`, `password_reset_tokens`, `login_attempts`, `user_totp` and `user_recovery_codes`.
- The app can read and write rows, but cannot delete rows from `users`.
- Depends on: `0001_core_foundation`.
- Rollback: **deletes every account**. Back up first.
- Tested: applied, used and rolled back in temporary databases.
- The Phase 02 app needs it. Until then the status page shows "Setup needed".

## 0001_core_foundation (Phase 01)

- Status: **pending**, not yet applied by the owner.
- Creates `schema_patches`, a record of applied patches. The app can read it but not change it.
- Creates `set_updated_at()`, a trigger function later tables will use.
- Allows `family_vault_app` to use the `public` schema.
- Depends on: the `family_vault_app` role.
- Rollback: removes both objects. No family data is affected.
- Tested: applied, re-applied (refused) and rolled back in temporary databases.
- Required since Phase 02.
