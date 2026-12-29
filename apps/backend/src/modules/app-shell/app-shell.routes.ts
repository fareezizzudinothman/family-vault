import { Router } from 'express';
import type { AppShellService } from './app-shell.service.js';

/** The service worker and the version. Both are public and say nothing about the family. */
export function appShellRoutes(shell: AppShellService): Router {
  const router = Router();
  // Browsers look here for a new version, so they must ask each time.
  router.use(['/sw.js', '/version.json'], (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-cache');
    next();
  });
  router.get('/sw.js', async (_req, res) => {
    res.type('text/javascript').send(await shell.serviceWorker());
  });
  router.get('/version.json', async (_req, res) => {
    const { version, build } = await shell.describe();
    res.json({ version, build });
  });
  return router;
}
