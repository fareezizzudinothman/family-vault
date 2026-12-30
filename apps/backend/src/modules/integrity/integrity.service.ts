import { createHash } from 'node:crypto';
import pg from 'pg';
import { findMissingPatches } from '../../../../../databases/connection/required-patches.js';
import type { LocalStorageService } from '../../services/storage/local-storage.service.js';

/**
 * Every column that names a stored file. A new module with files adds its column here.
 * Not `uploads`: those were never saved, are deleted after a while and are not in backups.
 */
const FILES = `
  SELECT storage_key AS key, size_bytes::float8 AS size, sha256 FROM document_versions
  UNION ALL SELECT storage_key, size_bytes::float8, sha256 FROM media
  UNION ALL SELECT preview_key, NULL, NULL FROM media WHERE preview_key IS NOT NULL
  UNION ALL SELECT thumbnail_key, NULL, NULL FROM media WHERE thumbnail_key IS NOT NULL
  UNION ALL SELECT photo_key, NULL, NULL FROM family_members WHERE photo_key IS NOT NULL
  UNION ALL SELECT logo_key, NULL, NULL FROM system_settings WHERE logo_key IS NOT NULL`;

/** Links where the database itself does not compare the families of both sides. */
const UNCHECKED_LINKS = `
  WITH family_tables AS (
    SELECT c.oid FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid
     WHERE c.relnamespace = current_schema()::regnamespace AND c.relkind = 'r'
       AND a.attname = 'family_id' AND NOT a.attisdropped)
  SELECT child.relname AS "childTable", child_column.attname AS "childColumn",
         parent.relname AS "parentTable", parent_column.attname AS "parentColumn"
    FROM pg_constraint k
    JOIN pg_class child ON child.oid = k.conrelid
    JOIN pg_class parent ON parent.oid = k.confrelid
    JOIN pg_attribute child_column
      ON child_column.attrelid = k.conrelid AND child_column.attnum = k.conkey[1]
    JOIN pg_attribute parent_column
      ON parent_column.attrelid = k.confrelid AND parent_column.attnum = k.confkey[1]
   WHERE k.contype = 'f' AND cardinality(k.conkey) = 1
     AND k.conrelid IN (SELECT oid FROM family_tables)
     AND k.confrelid IN (SELECT oid FROM family_tables)
   ORDER BY 1, 2`;

export interface IntegrityReport {
  missingPatches: string[];
  /** Files that a record names. */
  files: number;
  missing: string[];
  /** Another size or checksum than when the file was added. */
  damaged: string[];
  /** Files that no record names. They take space, but nothing is lost. */
  unused: string[];
  unfinishedUploads: number;
  /** Records that belong to one family and point to another. */
  mixedFamilies: { link: string; rows: number }[];
}

/** Compares the database with the stored files. Only reads, so it can run at any time. */
export async function checkIntegrity(
  pool: pg.Pool,
  storage: LocalStorageService,
): Promise<IntegrityReport> {
  const report: IntegrityReport = {
    missingPatches: await findMissingPatches(pool),
    files: 0,
    missing: [],
    damaged: [],
    unused: [],
    unfinishedUploads: 0,
    mixedFamilies: [],
  };
  if (report.missingPatches.length > 0) return report;

  // Listed before reading the records: a file added in between is then not called unused.
  const stored = await storage.listFiles();
  const { rows } = await pool.query<{ key: string; size: number | null; sha256: Buffer | null }>(
    FILES,
  );
  report.files = rows.length;
  for (const { key, size, sha256 } of rows) {
    const found = await measure(storage, key, sha256 !== null);
    if (!found) report.missing.push(key);
    else if ((size !== null && found.size !== size) || (sha256 && !found.sha256?.equals(sha256))) {
      report.damaged.push(key);
    }
  }
  const named = new Set(rows.map((row) => row.key));
  for (const { key } of stored) {
    if (named.has(key)) continue;
    if (key.startsWith('temp/')) report.unfinishedUploads++;
    else report.unused.push(key);
  }

  const links =
    await pool.query<Record<'childTable' | 'childColumn' | 'parentTable' | 'parentColumn', string>>(
      UNCHECKED_LINKS,
    );
  for (const link of links.rows) {
    // Names come from the database's own catalogue, and are quoted all the same.
    const [child, column, parent, target] = [
      link.childTable,
      link.childColumn,
      link.parentTable,
      link.parentColumn,
    ].map((name) => pg.escapeIdentifier(name));
    const result = await pool.query<{ rows: number }>(
      `SELECT count(*)::int AS rows FROM ${child} c JOIN ${parent} p ON p.${target} = c.${column}
        WHERE p.family_id <> c.family_id`,
    );
    const count = result.rows[0]!.rows;
    if (count > 0) {
      report.mixedFamilies.push({ link: `${link.childTable}.${link.childColumn}`, rows: count });
    }
  }
  return report;
}

/** Unused files are only a remark, because nothing is lost. */
export const isHealthy = (report: IntegrityReport): boolean =>
  report.missingPatches.length === 0 &&
  report.missing.length === 0 &&
  report.damaged.length === 0 &&
  report.mixedFamilies.length === 0;

async function measure(
  storage: LocalStorageService,
  key: string,
  withChecksum: boolean,
): Promise<{ size: number; sha256?: Buffer } | undefined> {
  try {
    if (!withChecksum) return { size: await storage.sizeOf(key) };
    const { stream, size } = await storage.getFile(key);
    const hash = createHash('sha256');
    for await (const chunk of stream) hash.update(chunk as Buffer);
    return { size, sha256: hash.digest() };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}
