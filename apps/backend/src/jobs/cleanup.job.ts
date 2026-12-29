import type pg from 'pg';
import type { Logger } from 'pino';
import type { DocumentsService } from '../modules/documents/documents.service.js';
import type { SettingsService } from '../modules/settings/settings.service.js';
import { deleteExpiredAuthData } from '../modules/auth/auth.repository.js';

const INTERVAL_MS = 60 * 60_000;

/** Hourly removal of expired sessions, used reset links, old login attempts and
 * uploads that were never saved. */
export function startCleanupJob(
  pool: pg.Pool,
  documents: DocumentsService,
  settings: SettingsService,
  logger: Logger,
): () => void {
  const run = () => {
    const { modules, security } = settings.current;
    if (modules.documents)
      documents.removeStaleUploads().catch((error: Error) => {
        logger.error({ reason: error.message }, 'Cleanup of unfinished uploads failed');
      });
    deleteExpiredAuthData(pool, security.sessionIdleMinutes * 60_000).catch((error: Error) => {
      logger.error({ reason: error.message }, 'Cleanup of expired login data failed');
    });
  };
  const timer = setInterval(run, INTERVAL_MS);
  timer.unref();
  return () => clearInterval(timer);
}
