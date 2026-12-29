import { Router } from 'express';
import type pg from 'pg';
import { checkDatabaseHealth } from '../../../../../databases/connection/database.health.js';
import { findMissingPatches } from '../../../../../databases/connection/required-patches.js';
import type { LocalStorageService } from '../../services/storage/local-storage.service.js';

/**
 * Public endpoints. Responses give only a short state; the cause goes to the server log.
 */
export function healthRoutes(pool: pg.Pool, storage: LocalStorageService): Router {
  const router = Router();

  router.get('/live', (_req, res) => {
    res.json({ data: { status: 'up' } });
  });

  router.get('/ready', async (req, res) => {
    const [database, files] = await Promise.all([checkDatabaseHealth(pool), storage.checkHealth()]);
    if (database.status === 'down') {
      req.log.error({ reason: database.reason }, 'Database health check failed');
    }
    const missing =
      database.status === 'up' ? await findMissingPatches(pool).catch(() => ['unknown']) : [];
    if (missing.length > 0) req.log.error({ missing }, 'Database patches are missing');
    if (!files.ok) req.log.error({ reason: files.reason }, 'Storage health check failed');

    const ready = database.status === 'up' && missing.length === 0 && files.ok;
    res.status(ready ? 200 : 503).json({
      data: {
        status: ready ? 'up' : 'down',
        checks: {
          database:
            database.status === 'up' && missing.length > 0 ? 'setup_needed' : database.status,
          storage: files.ok ? 'up' : 'down',
        },
      },
    });
  });

  return router;
}
