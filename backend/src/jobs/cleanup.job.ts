import type pg from 'pg';
import type { Logger } from 'pino';
import { deleteExpiredAuthData } from '../modules/auth/auth.repository.js';

const INTERVAL_MS = 60 * 60_000;

/** Hourly removal of expired sessions, used reset links and old login attempts. */
export function startCleanupJob(pool: pg.Pool, sessionIdleMs: number, logger: Logger): () => void {
  const run = () => {
    deleteExpiredAuthData(pool, sessionIdleMs).catch((error: Error) => {
      logger.error({ reason: error.message }, 'Cleanup of expired login data failed');
    });
  };
  const timer = setInterval(run, INTERVAL_MS);
  timer.unref();
  return () => clearInterval(timer);
}
