import type pg from 'pg';
import type { Logger } from 'pino';
import { CalendarService } from './modules/calendar/calendar.service.js';
import { DatesService } from './modules/calendar/dates.service.js';
import { ChildrenService } from './modules/children/children.service.js';
import { ContactsService } from './modules/contacts/contacts.service.js';
import { DocumentsService } from './modules/documents/documents.service.js';
import { EmergencyService } from './modules/emergency/emergency.service.js';
import { FinancesService } from './modules/finances/finances.service.js';
import { GalleryService } from './modules/gallery/gallery.service.js';
import { InsuranceService } from './modules/insurance/insurance.service.js';
import { NotesService } from './modules/notes/notes.service.js';
import { AssetService, PropertyService } from './modules/property/property.service.js';
import { RemindersService } from './modules/reminders/reminders.service.js';
import type { SettingsService } from './modules/settings/settings.service.js';
import { SubscriptionsService } from './modules/subscriptions/subscriptions.service.js';
import { VehiclesService } from './modules/vehicles/vehicles.service.js';
import type { Mailer } from './services/mail/mailer.js';
import type { LocalStorageService } from './services/storage/local-storage.service.js';

export interface ServiceDependencies {
  pool: pg.Pool;
  storage: LocalStorageService;
  settings: SettingsService;
  mailer: Mailer;
  logger: Logger;
  appUrl: string;
}

/** The modules that use each other. Shared by the web server and the background jobs. */
export function createServices(dependencies: ServiceDependencies) {
  const { pool, storage, settings, mailer, logger, appUrl } = dependencies;
  const documents = new DocumentsService(pool, storage, settings, logger);
  const gallery = new GalleryService(pool, storage, settings, logger);
  const children = new ChildrenService(pool, settings);
  const insurance = new InsuranceService(pool, settings);
  const vehicles = new VehiclesService(pool, settings);
  const property = new PropertyService(pool, settings);
  const assets = new AssetService(pool, settings);
  const subscriptions = new SubscriptionsService(pool, settings);
  const notes = new NotesService(pool, settings);
  const finances = new FinancesService(pool, settings, {
    property,
    assets,
    vehicles,
    insurance,
    subscriptions,
  });
  const contacts = new ContactsService(pool, settings);
  const emergency = new EmergencyService(pool, settings, { children, insurance });
  const dates = new DatesService(pool, settings, {
    documents,
    children,
    insurance,
    vehicles,
    property,
    assets,
    subscriptions,
    finances,
    emergency,
  });
  const calendar = new CalendarService(pool, settings, dates);
  const reminders = new RemindersService(pool, settings, calendar, dates, mailer, appUrl, logger);
  return {
    documents,
    gallery,
    children,
    insurance,
    vehicles,
    property,
    assets,
    finances,
    contacts,
    emergency,
    dates,
    calendar,
    reminders,
    notes,
    subscriptions,
  };
}
export type Services = ReturnType<typeof createServices>;
