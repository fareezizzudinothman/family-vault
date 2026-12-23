import path from 'node:path';
import express, { type Express } from 'express';
import type pg from 'pg';
import type { Logger } from 'pino';
import type { AppConfig } from './config/app.config.js';
import { FRONTEND_ROOT, PDFJS_ROOT } from './config/paths.js';
import { loadSession } from './middleware/authentication.js';
import { rejectCrossSite } from './middleware/csrf.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { requestLogger } from './middleware/request-logger.js';
import { apiRateLimiter, noStore, securityHeaders } from './middleware/security.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { SessionCookie } from './modules/auth/session-cookie.js';
import { auditRoutes } from './modules/audit/audit.routes.js';
import { InvitationsService } from './modules/invitations/invitations.service.js';
import { invitationsRoutes } from './modules/invitations/invitations.routes.js';
import { familyRoutes, usersRoutes } from './modules/users/users.routes.js';
import { UsersService } from './modules/users/users.service.js';
import { DocumentsService } from './modules/documents/documents.service.js';
import { documentsRoutes } from './modules/documents/documents.routes.js';
import { MembersService } from './modules/members/members.service.js';
import { membersRoutes } from './modules/members/members.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import type { Mailer } from './services/mail/mailer.js';
import type { LocalStorageService } from './services/storage/local-storage.service.js';

export interface AppDependencies {
  config: Pick<AppConfig, 'trustProxyHops' | 'apiRateLimit' | 'auth' | 'storage'>;
  logger: Logger;
  pool: pg.Pool;
  storage: LocalStorageService;
  mailer: Mailer;
}

/** Builds the app without opening a port, so tests can use it directly. */
export function createApp({ config, logger, pool, storage, mailer }: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops);

  app.use(requestLogger(logger));
  app.use(securityHeaders());

  app.use('/api', noStore, apiRateLimiter(config.apiRateLimit), express.json({ limit: '100kb' }));
  app.use('/api/health', healthRoutes(pool, storage));

  const authService = new AuthService(pool, config.auth, mailer, logger);
  const sessionCookie = new SessionCookie(config.auth.secureCookies);
  app.use('/api', rejectCrossSite, loadSession(authService, sessionCookie));
  app.use('/api/auth', authRoutes(authService, sessionCookie));

  const usersService = new UsersService(pool);
  app.use('/api/users', usersRoutes(usersService, authService));
  app.use('/api/family', familyRoutes(usersService));
  const invitations = new InvitationsService(pool, config.auth.appUrl, mailer, logger);
  app.use('/api/invitations', invitationsRoutes(invitations));
  app.use('/api/audit', auditRoutes(pool));
  app.use('/api/members', membersRoutes(new MembersService(pool, storage, logger)));
  const documents = new DocumentsService(pool, storage, config.storage.maxFileSize, logger);
  app.use('/api/documents', documentsRoutes(documents));
  app.use('/api', notFound);

  // Only these folders are public. Private files are never served from here.
  app.use('/src', express.static(path.join(FRONTEND_ROOT, 'src'), { index: false }));
  for (const folder of ['build', 'cmaps', 'standard_fonts', 'wasm']) {
    app.use(`/vendor/pdfjs/${folder}`, express.static(path.join(PDFJS_ROOT, folder)));
  }
  app.use(express.static(path.join(FRONTEND_ROOT, 'public')));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
