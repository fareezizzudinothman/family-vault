import type pg from 'pg';

/** Patches this version of the application needs. The owner applies them manually. */
export const REQUIRED_PATCHES = [
  '0001_core_foundation',
  '0002_authentication',
  '0003_user_management',
  '0004_family_members',
  '0005_documents',
  '0006_system_settings',
  '0007_gallery',
  '0008_children',
  '0009_insurance',
  '0010_vehicles',
  '0011_property',
  '0012_finances',
  '0013_contacts_emergency',
  '0014_calendar_reminders',
  '0015_notes_household',
  '0016_username',
] as const;

/** Returns the required patches that are missing. Only reads; never changes the schema. */
export async function findMissingPatches(pool: pg.Pool): Promise<string[]> {
  const { rows } = await pool.query<{ ledger: string | null }>(
    "SELECT to_regclass('schema_patches') AS ledger",
  );
  if (!rows[0]?.ledger) return [...REQUIRED_PATCHES];
  const applied = await pool.query<{ patch_name: string }>('SELECT patch_name FROM schema_patches');
  const names = new Set(applied.rows.map((row) => row.patch_name));
  return REQUIRED_PATCHES.filter((name) => !names.has(name));
}
