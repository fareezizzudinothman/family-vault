import path from 'node:path';
import { loadDatabaseConfig } from '../../../../databases/connection/database.config.js';
import { createDatabasePool } from '../../../../databases/connection/database.pool.js';
import { PROJECT_ROOT } from '../config/paths.js';
import { checkIntegrity, isHealthy } from '../modules/integrity/integrity.service.js';
import { LocalStorageService } from '../services/storage/local-storage.service.js';

/** Compares the database with the stored files. Changes nothing. */
const SHOWN = 20;
const say = (line: string) => void process.stdout.write(`${line}\n`);
const list = (title: string, items: string[]) => {
  if (items.length === 0) return;
  say(`${title}: ${items.length}`);
  for (const item of items.slice(0, SHOWN)) say(`  ${item}`);
  if (items.length > SHOWN) say(`  and ${items.length - SHOWN} more`);
};

const root = path.resolve(PROJECT_ROOT, process.env.STORAGE_ROOT ?? './storage');
const pool = createDatabasePool(loadDatabaseConfig(process.env), () => undefined);
try {
  const report = await checkIntegrity(pool, new LocalStorageService(root));
  list('PROBLEM - database patches not applied', report.missingPatches);
  list('PROBLEM - files that are missing', report.missing);
  list('PROBLEM - files that changed or are damaged', report.damaged);
  list(
    'PROBLEM - records that point to another family',
    report.mixedFamilies.map(({ link, rows }) => `${link}: ${rows}`),
  );
  list('Note - files without a record (nothing is lost, they only take space)', report.unused);
  if (report.unfinishedUploads) say(`Note - unfinished uploads: ${report.unfinishedUploads}`);
  if (isHealthy(report)) say(`OK. ${report.files} files match their records.`);
  else process.exitCode = 1;
} catch (error) {
  process.stderr.write(`The check could not finish: ${(error as Error).message}\n`);
  process.exitCode = 2;
} finally {
  await pool.end();
}
