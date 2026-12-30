import { createDatabasePool } from '../../../databases/connection/database.pool.js';
import { checkDatabaseHealth } from '../../../databases/connection/database.health.js';
import { findMissingPatches } from '../../../databases/connection/required-patches.js';
import { createApp } from './app.js';
import { loadAppConfig, type AppConfig } from './config/app.config.js';
import { startCleanupJob } from './jobs/cleanup.job.js';
import { startReminderJob } from './jobs/reminder.job.js';
import { defaultSettings, SettingsService } from './modules/settings/settings.service.js';
import { createServices } from './services.js';
import { createMailer } from './services/mail/mailer.js';
import { LocalStorageService } from './services/storage/local-storage.service.js';
import { createLogger } from './utils/logger.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function loadConfigOrExit(): AppConfig {
  try {
    return loadAppConfig(process.env);
  } catch (error) {
    process.stderr.write(
      `${(error as Error).message}\nSee databases/connection/database.conf, made by: npm run setup\n`,
    );
    process.exit(1);
  }
}

const config = loadConfigOrExit();
const logger = createLogger(config.logLevel);
const pool = createDatabasePool(config.database, (error) => {
  logger.error({ reason: error.message }, 'Idle database connection lost');
});
const storage = new LocalStorageService(config.storage.root);

const settings = new SettingsService(pool, storage, defaultSettings(config), logger);

// Problems here are logged rather than fatal: the app stays reachable and
// /api/health/ready reports what is down until it recovers.
try {
  // First, because the settings may name another storage folder.
  await settings.ensureLoaded();
} catch (error) {
  logger.error({ reason: (error as Error).message }, 'Settings could not be loaded yet');
}
try {
  await storage.ensureStructure();
} catch (error) {
  logger.error({ reason: (error as Error).message }, 'Storage folders could not be prepared');
}
const [storageCheck, database] = await Promise.all([
  storage.verifyStoragePath(),
  checkDatabaseHealth(pool),
]);
if (!storageCheck.ok) logger.error({ reason: storageCheck.reason }, 'Storage is not usable');
if (database.status === 'down') {
  logger.error({ reason: database.reason }, 'Database unavailable');
} else {
  const missing = await findMissingPatches(pool);
  if (missing.length > 0) {
    logger.error({ missing }, 'Database tables are missing: see README.md');
  }
}

const mailer = createMailer(config.mail);
const { appUrl } = config.auth;
const services = createServices({ pool, storage, settings, mailer, logger, appUrl });
const app = createApp({ config, logger, pool, storage, mailer, settings, services });
const stopJobs = [
  startCleanupJob(pool, services.documents, settings, logger),
  startReminderJob(services.reminders, logger),
];
const server = app.listen(config.port, config.host, (error) => {
  if (error) {
    logger.fatal({ reason: error.message }, 'Could not start the web server');
    process.exit(1);
  }
  logger.info(`Family Vault is running at http://${config.host}:${config.port}`);
});
// Large files over a slow mobile connection need more than the default five minutes.
server.requestTimeout = 20 * 60_000;

let stopping = false;
function shutdown(signal: string): void {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'Shutting down');
  for (const stop of stopJobs) stop();
  setTimeout(() => {
    logger.error('Shutdown timed out');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

  server.close(() => {
    pool.end().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  });
  server.closeIdleConnections();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
