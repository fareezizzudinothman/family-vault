import { Router } from 'express';
import type pg from 'pg';
import { checkDatabaseHealth } from '../../../../databases/connection/database.health.js';
import type { LocalStorageService } from '../../services/storage/local-storage.service.js';

/**
 * Public endpoints. Responses say only up or down; the cause goes to the server log.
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
    if (!files.ok) req.log.error({ reason: files.reason }, 'Storage health check failed');

    const ready = database.status === 'up' && files.ok;
    res.status(ready ? 200 : 503).json({
      data: {
        status: ready ? 'up' : 'down',
        checks: { database: database.status, storage: files.ok ? 'up' : 'down' },
      },
    });
  });

  return router;
}
