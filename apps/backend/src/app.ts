import path from 'node:path';
import express, { type Express } from 'express';
import type pg from 'pg';
import type { Logger } from 'pino';
import type { AppConfig, AuthConfig } from './config/app.config.js';
import { FRONTEND_ROOT, PDFJS_ROOT } from './config/paths.js';
import { loadSession, requireAuth } from './middleware/authentication.js';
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
import { insuranceRoutes } from './modules/insurance/insurance.routes.js';
import { assetSchema, propertySchema } from './modules/property/property.schemas.js';
import { financesRoutes } from './modules/finances/finances.routes.js';
import { contactsRoutes } from './modules/contacts/contacts.routes.js';
import { ContactsService } from './modules/contacts/contacts.service.js';
import { emergencyRoutes } from './modules/emergency/emergency.routes.js';
import { EmergencyService } from './modules/emergency/emergency.service.js';
import { FinancesService } from './modules/finances/finances.service.js';
import { AssetService, PropertyService } from './modules/property/property.service.js';
import { ownedItemRoutes } from './modules/records/owned-items.routes.js';
import { vehiclesRoutes } from './modules/vehicles/vehicles.routes.js';
import { VehiclesService } from './modules/vehicles/vehicles.service.js';
import { InsuranceService } from './modules/insurance/insurance.service.js';
import { childrenRoutes } from './modules/children/children.routes.js';
import { ChildrenService } from './modules/children/children.service.js';
import { galleryRoutes } from './modules/gallery/gallery.routes.js';
import { GalleryService } from './modules/gallery/gallery.service.js';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import {
  publicSettingsRoutes,
  requireModule,
  settingsRoutes,
} from './modules/settings/settings.routes.js';
import type { SettingsService } from './modules/settings/settings.service.js';
import { healthRoutes } from './modules/health/health.routes.js';
import type { Mailer } from './services/mail/mailer.js';
import type { LocalStorageService } from './services/storage/local-storage.service.js';

export interface AppDependencies {
  config: Pick<AppConfig, 'trustProxyHops' | 'apiRateLimit' | 'auth'>;
  logger: Logger;
  pool: pg.Pool;
  storage: LocalStorageService;
  mailer: Mailer;
  settings: SettingsService;
}

/** Builds the app without opening a port, so tests can use it directly. */
export function createApp({
  config,
  logger,
  pool,
  storage,
  mailer,
  settings,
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
  const documents = new DocumentsService(pool, storage, settings, logger);
  app.use(
    '/api/documents',
    requireAuth,
    requireModule(settings, 'documents'),
    documentsRoutes(documents),
  );
  const gallery = new GalleryService(pool, storage, settings, logger);
  app.use(
    '/api/gallery',
    requireAuth,
    requireModule(settings, 'gallery'),
    galleryRoutes(gallery, storage),
  );
  const children = new ChildrenService(pool, settings);
  const insurance = new InsuranceService(pool, settings);
  app.use(
    '/api/insurance',
    requireAuth,
    requireModule(settings, 'insurance'),
    insuranceRoutes(insurance),
  );
  const vehicles = new VehiclesService(pool, settings);
  app.use(
    '/api/vehicles',
    requireAuth,
    requireModule(settings, 'vehicles'),
    vehiclesRoutes(vehicles),
  );
  const property = new PropertyService(pool, settings);
  const propertyOn = [requireAuth, requireModule(settings, 'property')];
  const propertyMay = { view: 'property.view', manage: 'property.manage' } as const;
  app.use('/api/properties', propertyOn, ownedItemRoutes(property, propertySchema, propertyMay));
  const assets = new AssetService(pool, settings);
  app.use('/api/assets', propertyOn, ownedItemRoutes(assets, assetSchema, propertyMay));
  const finances = new FinancesService(pool, settings, { property, assets, vehicles, insurance });
  app.use(
    '/api/finances',
    requireAuth,
    requireModule(settings, 'finances'),
    financesRoutes(finances),
  );
  app.use(
    '/api/contacts',
    requireAuth,
    requireModule(settings, 'contacts'),
    contactsRoutes(new ContactsService(pool, settings)),
  );
  const emergency = new EmergencyService(pool, settings, { children, insurance });
  app.use(
    '/api/emergency',
    requireAuth,
    requireModule(settings, 'emergency'),
    emergencyRoutes(emergency),
  );
  app.use(
    '/api/children',
    requireAuth,
    requireModule(settings, 'children'),
    childrenRoutes(children),
  );
  app.use(
    '/api/dashboard',
    dashboardRoutes(
      pool,
      documents,
      gallery,
      children,
      insurance,
      vehicles,
      property,
      finances,
      emergency,
      settings,
    ),
  );
  app.use('/api/settings', settingsRoutes(settings, pool, storage));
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
