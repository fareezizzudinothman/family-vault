import path from 'node:path';
import express, { type Express } from 'express';
import type pg from 'pg';
import type { Logger } from 'pino';
import type { AppConfig } from './config/app.config.js';
import { FRONTEND_ROOT } from './config/paths.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { requestLogger } from './middleware/request-logger.js';
import { apiRateLimiter, noStore, securityHeaders } from './middleware/security.js';
import { healthRoutes } from './modules/health/health.routes.js';
import type { LocalStorageService } from './services/storage/local-storage.service.js';

export interface AppDependencies {
  config: Pick<AppConfig, 'trustProxyHops' | 'apiRateLimit'>;
  logger: Logger;
  pool: pg.Pool;
  storage: LocalStorageService;
}

/** Builds the app without opening a port, so tests can use it directly. */
export function createApp({ config, logger, pool, storage }: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops);

  app.use(requestLogger(logger));
  app.use(securityHeaders());

  app.use('/api', noStore, apiRateLimiter(config.apiRateLimit), express.json({ limit: '100kb' }));
  app.use('/api/health', healthRoutes(pool, storage));
  app.use('/api', notFound);

  // Only these two folders are public. Private files are never served from here.
  app.use('/src', express.static(path.join(FRONTEND_ROOT, 'src'), { index: false }));
  app.use(express.static(path.join(FRONTEND_ROOT, 'public')));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
