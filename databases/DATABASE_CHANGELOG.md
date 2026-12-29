# Database Changelog

Newest first. Production is patched separately and by hand.

## 0015_notes_household (Phase 15)

- Status: applied to the local database on 2026-12-29. **Pending** for production.
- Creates `notes`, `note_members`, `note_documents`, `note_photos`, `note_favourites`, `subscriptions`, `subscription_documents` and `asset_maintenance`. Adds the empty column `assets.condition`; nothing stored is changed.
- Depends on: `0003_user_management`, `0004_family_members`, `0005_documents`, `0007_gallery`, `0011_property`.
- Rollback: **deletes all notes and subscriptions, and the condition and maintenance of things**. The things themselves, documents, photos and people stay.
- Tested: applied, used and rolled back in temporary databases.

## 0014_calendar_reminders (Phase 14)

- Status: applied to the local database on 2026-12-29. **Pending** for production.
- Creates `calendar_events`, `calendar_event_members`, `calendar_event_documents`, `reminder_settings` and `hidden_reminders`. Changes no existing table.
- Depends on: `0003_user_management`, `0004_family_members`, `0005_documents`.
- Rollback: **deletes all calendar events and what everyone chose for their reminders**. Birthdays, expiry dates, family members and documents stay.
- Tested: applied, used and rolled back in temporary databases.

## 0013_contacts_emergency (Phase 13)

- Status: applied to the local database on 2026-12-29. **Pending** for production.
- Creates `contacts`, `contact_documents`, `emergency_profiles`, `emergency_profile_documents`, `emergency_conditions`, `emergency_allergies` and `emergency_medications`. Changes no existing table.
- Depends on: `0004_family_members`, `0005_documents`.
- Rollback: **deletes all contacts and all emergency profiles with their conditions, allergies and medicines**. Family members, their emergency contacts, and documents stay.
- Tested: applied, used and rolled back in temporary databases.

## 0012_finances (Phase 12)

- Status: applied to the local database on 2026-12-29. **Pending** for production.
- Creates `savings`, `saving_documents`, `saving_balances`, `loans`, `loan_documents`, `loan_payments`, `commitments`, `commitment_documents` and `commitment_payments`.
- Adds the empty column `vehicles.current_value`. Existing vehicles keep all their data.
- Depends on: `0004_family_members`, `0005_documents`, `0010_vehicles`.
- Rollback: **deletes all savings, loans and commitments with their balances and payments, and the current value of every vehicle**. Documents, properties and vehicles stay.
- Tested: applied, used and rolled back in temporary databases.

## 0011_property (Phase 11)

- Status: applied to the local database on 2026-12-28. **Pending** for production.
- Creates `properties`, `property_owners`, `property_documents`, `property_photos`, `property_valuations`, `property_maintenance`, `property_utilities`, `assets`, `asset_documents`, `asset_photos` and `asset_valuations`. Changes no existing table.
- Depends on: `0004_family_members`, `0005_documents`, `0007_gallery`, `0009_insurance`.
- Rollback: **deletes every property and asset with its owners, bills, maintenance and valuations**. Documents, photos and policies stay.
- Tested: applied, used and rolled back in temporary databases.

## 0010_vehicles (Phase 10)

- Status: applied to the local database on 2026-12-28. **Pending** for production.
- Creates `vehicles`, `vehicle_documents`, `vehicle_maintenance`, `vehicle_road_tax` and `vehicle_workshops`.
- Depends on: `0004_family_members`, `0005_documents`, `0009_insurance`.
- Rollback: **deletes every vehicle with its history, road tax, workshops and loan**. Family profiles, documents and policies stay.
- Tested: applied, used and rolled back in temporary databases.

## 0009_insurance (Phase 09)

- Status: applied to the local database on 2026-12-23. **Pending** for production.
- Creates `insurance_policies`, `insurance_insured`, `insurance_documents`, `insurance_claims` and `insurance_payments`.
- Depends on: `0004_family_members`, `0005_documents`.
- Rollback: **deletes every insurance policy, claim and payment**. Family profiles and documents stay.
- Tested: applied, used and rolled back in temporary databases.

## 0008_children (Phase 08)

- Status: applied to the local database on 2026-12-23. **Pending** for production.
- Creates `children` and nine tables for its records: `child_growth`, `child_vaccinations`, `child_allergies`, `child_medications`, `child_medical_records`, `child_doctors`, `child_schools`, `child_school_fees` and `child_milestones`.
- Depends on: `0004_family_members`, `0007_gallery`.
- Rollback: **deletes every record about children**. Family profiles and photos stay.
- Tested: applied, used and rolled back in temporary databases.

## 0007_gallery (Phase 07)

- Status: applied to the local database on 2026-12-23. **Pending** for production.
- Creates `media`, `albums`, `album_media`, `media_tags`, `media_members` and `media_favourites`.
- Depends on: `0004_family_members`.
- Rollback: **deletes every photo, video and album record**. The files stay on disk, but without names, dates or owners.
- Tested: applied, used and rolled back in temporary databases.

## 0006_system_settings (System Settings)

- Status: applied to the local database on 2026-12-23. **Pending** for production.
- Creates `system_settings` with its only row. The app can change the row, but not add or delete rows.
- Depends on: `0001_core_foundation`.
- Rollback: deletes all settings. If files were moved in the app, read the note in the rollback file first.
- Tested: applied, used and rolled back in temporary databases.

## 0005_documents (Phase 06)

- Status: applied to the local database on 2026-12-23. **Pending** for production.
- Creates `documents`, `document_versions`, `document_tags`, `document_members` and `uploads`.
- Depends on: `0004_family_members`.
- Rollback: **deletes every document record**. The files stay on disk, but without names or owners.
- Tested: applied, used and rolled back in temporary databases.

## 0004_family_members (Phase 04)

- Status: applied to the local database on 2026-12-23. **Pending** for production.
- Creates `family_members`, `member_phones`, `member_addresses`, `member_emergency_contacts`, `member_identifications`, `member_relationships` and `member_events`.
- The app cannot delete rows from `family_members`; people are archived.
- Links between tables include the family, so records of two families can never be connected.
- Depends on: `0003_user_management`.
- Rollback: **deletes every family member profile**. Photo files stay on disk.
- Tested: applied, used and rolled back in temporary databases.

## 0003_user_management (Phase 03)

- Status: applied to the local database on 2026-12-23. **Pending** for production.
- Creates `families`, `user_permissions`, `invitations` and `audit_log`.
- Adds `family_id` and `role` to `users`. Accounts that already exist join one family, "My Family"; the oldest active one becomes Super Admin.
- The app can add and read `audit_log` rows, but not change or delete them.
- Depends on: `0002_authentication`.
- Rollback: **deletes families, roles, invitations and the activity log**. Accounts stay.
- Tested: applied to an empty database and to one with existing accounts, and rolled back.

## 0002_authentication (Phase 02)

- Status: applied to the local database on 2026-12-23. **Pending** for production.
- Creates `users`, `sessions`, `password_reset_tokens`, `login_attempts`, `user_totp` and `user_recovery_codes`.
- The app can read and write rows, but cannot delete rows from `users`.
- Depends on: `0001_core_foundation`.
- Rollback: **deletes every account**. Back up first.
- Tested: applied, used and rolled back in temporary databases.
- The Phase 02 app needs it. Until then the status page shows "Setup needed".

## 0001_core_foundation (Phase 01)

- Status: applied to the local database on 2026-12-23. **Pending** for production.
- Creates the schema `family_vault`, which holds everything.
- Creates `schema_patches`, a record of applied patches. The app can read it but not change it.
- Creates `set_updated_at()`, a trigger function later tables will use.
- Allows `iprfamily_vault` to use the `family_vault` schema.
- Depends on: the `iprfamily_vault` role.
- Rollback: removes both objects. No family data is affected.
- Tested: applied, re-applied (refused) and rolled back in temporary databases.
- Required since Phase 02.
