import path from 'node:path';
import express, { type Express } from 'express';
import type pg from 'pg';
import type { Logger } from 'pino';
import type { AppConfig, AuthConfig } from './config/app.config.js';
import { FRONTEND_ROOT, PACKAGE_FILE, PDFJS_ROOT } from './config/paths.js';
import { loadSession, requireAuth } from './middleware/authentication.js';
import { rejectCrossSite } from './middleware/csrf.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { requestLogger } from './middleware/request-logger.js';
import { apiRateLimiter, noStore, securityHeaders } from './middleware/security.js';
import { appShellRoutes } from './modules/app-shell/app-shell.routes.js';
import { AppShellService } from './modules/app-shell/app-shell.service.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { SessionCookie } from './modules/auth/session-cookie.js';
import { auditRoutes } from './modules/audit/audit.routes.js';
import { InvitationsService } from './modules/invitations/invitations.service.js';
import { invitationsRoutes } from './modules/invitations/invitations.routes.js';
import { familyRoutes, usersRoutes } from './modules/users/users.routes.js';
import { UsersService } from './modules/users/users.service.js';
import { documentsRoutes } from './modules/documents/documents.routes.js';
import { MembersService } from './modules/members/members.service.js';
import { membersRoutes } from './modules/members/members.routes.js';
import { insuranceRoutes } from './modules/insurance/insurance.routes.js';
import { assetSchema, propertySchema } from './modules/property/property.schemas.js';
import { financesRoutes } from './modules/finances/finances.routes.js';
import { contactsRoutes } from './modules/contacts/contacts.routes.js';
import { emergencyRoutes } from './modules/emergency/emergency.routes.js';
import { ownedItemRoutes } from './modules/records/owned-items.routes.js';
import { subscriptionSchema } from './modules/subscriptions/subscriptions.schemas.js';
import { notesRoutes } from './modules/notes/notes.routes.js';
import { vehiclesRoutes } from './modules/vehicles/vehicles.routes.js';
import { calendarRoutes } from './modules/calendar/calendar.routes.js';
import { remindersRoutes } from './modules/reminders/reminders.routes.js';
import { childrenRoutes } from './modules/children/children.routes.js';
import { galleryRoutes } from './modules/gallery/gallery.routes.js';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import {
  publicSettingsRoutes,
  requireModule,
  settingsRoutes,
} from './modules/settings/settings.routes.js';
import type { SettingsService } from './modules/settings/settings.service.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { createServices, type Services } from './services.js';
import type { Mailer } from './services/mail/mailer.js';
import type { LocalStorageService } from './services/storage/local-storage.service.js';

export interface AppDependencies {
  config: Pick<AppConfig, 'trustProxyHops' | 'apiRateLimit' | 'auth'>;
  logger: Logger;
  pool: pg.Pool;
  storage: LocalStorageService;
  mailer: Mailer;
  settings: SettingsService;
  /** Given by the server, which also uses them for background jobs. */
  services?: Services;
}

/** Builds the app without opening a port, so tests can use it directly. */
export function createApp({
  config,
  logger,
  pool,
  storage,
  mailer,
  settings,
  services = createServices({
    pool,
    storage,
    settings,
    mailer,
    logger,
    appUrl: config.auth.appUrl,
  }),
}: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops);

  app.use(requestLogger(logger));
  app.use(securityHeaders());

  app.use('/api', noStore, apiRateLimiter(config.apiRateLimit), express.json({ limit: '100kb' }));
  app.use('/api/health', healthRoutes(pool, storage));

  app.use('/api', async (_req, _res, next) => {
    await settings.ensureLoaded();
    next();
  });
  app.use('/api/settings', publicSettingsRoutes(settings));

  // Read each time, so changed settings apply at once.
  const auth: AuthConfig = {
    ...config.auth,
    get sessionIdleMs() {
      return settings.current.security.sessionIdleMinutes * 60_000;
    },
    get sessionMaxMs() {
      return settings.current.security.sessionMaxHours * 3_600_000;
    },
    get passwordMin() {
      return settings.current.security.passwordMin;
    },
  };
  const authService = new AuthService(pool, auth, mailer, logger);
  const sessionCookie = new SessionCookie(config.auth.secureCookies);
  app.use('/api', rejectCrossSite, loadSession(authService, sessionCookie));
  app.use('/api/auth', authRoutes(authService, sessionCookie));

  const usersService = new UsersService(pool);
  app.use('/api/users', usersRoutes(usersService, authService));
  app.use('/api/family', familyRoutes(usersService));
  const invitations = new InvitationsService(pool, auth, mailer, logger);
  app.use('/api/invitations', invitationsRoutes(invitations));
  app.use('/api/audit', auditRoutes(pool));
  app.use('/api/members/tree', requireAuth, requireModule(settings, 'familyTree'));
  app.use('/api/members', membersRoutes(new MembersService(pool, storage, logger)));
  app.use(
    '/api/documents',
    requireAuth,
    requireModule(settings, 'documents'),
    documentsRoutes(services.documents),
  );
  app.use(
    '/api/gallery',
    requireAuth,
    requireModule(settings, 'gallery'),
    galleryRoutes(services.gallery, storage),
  );
  app.use(
    '/api/insurance',
    requireAuth,
    requireModule(settings, 'insurance'),
    insuranceRoutes(services.insurance),
  );
  app.use(
    '/api/vehicles',
    requireAuth,
    requireModule(settings, 'vehicles'),
    vehiclesRoutes(services.vehicles),
  );
  const propertyMay = { view: 'property.view', manage: 'property.manage' } as const;
  app.use(
    '/api/properties',
    requireAuth,
    requireModule(settings, 'property'),
    ownedItemRoutes(services.property, propertySchema, propertyMay),
  );
  app.use(
    '/api/assets',
    requireAuth,
    requireModule(settings, 'inventory'),
    ownedItemRoutes(services.assets, assetSchema, propertyMay),
  );
  app.use(
    '/api/subscriptions',
    requireAuth,
    requireModule(settings, 'subscriptions'),
    ownedItemRoutes(services.subscriptions, subscriptionSchema, {
      view: 'subscriptions.view',
      manage: 'subscriptions.manage',
    }),
  );
  app.use('/api/notes', requireAuth, requireModule(settings, 'notes'), notesRoutes(services.notes));
  app.use(
    '/api/finances',
    requireAuth,
    requireModule(settings, 'finances'),
    financesRoutes(services.finances),
  );
  app.use(
    '/api/contacts',
    requireAuth,
    requireModule(settings, 'contacts'),
    contactsRoutes(services.contacts),
  );
  app.use(
    '/api/emergency',
    requireAuth,
    requireModule(settings, 'emergency'),
    emergencyRoutes(services.emergency),
  );
  app.use(
    '/api/children',
    requireAuth,
    requireModule(settings, 'children'),
    childrenRoutes(services.children),
  );
  app.use(
    '/api/calendar',
    requireAuth,
    requireModule(settings, 'calendar'),
    calendarRoutes(services.calendar),
  );
  app.use(
    '/api/reminders',
    requireAuth,
    requireModule(settings, 'reminders'),
    remindersRoutes(services.reminders),
  );
  app.use('/api/dashboard', dashboardRoutes(pool, services, settings));
  app.use('/api/settings', settingsRoutes(settings, pool, storage));
  app.use('/api', notFound);

  // Before the folders, because the service worker is completed with the list of files.
  app.use(appShellRoutes(new AppShellService(FRONTEND_ROOT, PACKAGE_FILE)));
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
