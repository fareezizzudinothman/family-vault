import { pipeline } from 'node:stream/promises';
import express, { Router, type RequestHandler } from 'express';
import type pg from 'pg';
import { checkDatabaseHealth } from '../../../../databases/connection/database.health.js';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import { FILE_TYPES } from '../../services/storage/file-type.js';
import type { LocalStorageService } from '../../services/storage/local-storage.service.js';
import { AppError } from '../../utils/app-error.js';
import { validate } from '../../utils/validate.js';
import { PHOTO_MAX_BYTES, PHOTO_TYPES } from '../members/photo.js';
import { MODULES, pathSchema, updateSchema, type ModuleName } from './settings.schemas.js';
import type { SettingsService } from './settings.service.js';
import type { StorageMover } from './storage-move.js';

/** Blocks the routes of a module that was turned off. Its data stays. */
export function requireModule(settings: SettingsService, name: ModuleName): RequestHandler {
  return (_req, _res, next) => {
    if (!settings.current.modules[name]) {
      throw new AppError(403, 'MODULE_OFF', `${MODULES[name]} is turned off.`);
    }
    next();
  };
}

/** Name, logo and appearance. Needed on the login page, so there is no login here. */
export function publicSettingsRoutes(settings: SettingsService): Router {
  const router = Router();
  router.get('/public', (_req, res) => {
    res.json({ data: settings.publicSettings() });
  });
  router.get('/logo', async (_req, res) => {
    const { stream, size } = await settings.getLogo();
    res.set({ 'Content-Type': 'image/webp', 'Content-Length': String(size) });
    await pipeline(stream, res);
  });
  return router;
}

export function settingsRoutes(
  settings: SettingsService,
  mover: StorageMover,
  pool: pg.Pool,
  storage: LocalStorageService,
): Router {
  const router = Router();
  router.use(requirePermission('settings.manage'));

  router.get('/', (_req, res) => {
    res.json({ data: { ...settings.get(), supportedExtensions: Object.keys(FILE_TYPES) } });
  });
  router.put('/', async (req, res) => {
    const { version, settings: next } = validate(updateSchema, req.body);
    await settings.update(getAuth(req), version, next, clientOf(req).ip);
    res.status(204).end();
  });

  router.put(
    '/logo',
    express.raw({ type: PHOTO_TYPES, limit: PHOTO_MAX_BYTES }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body)) {
        throw new AppError(415, 'INVALID_PHOTO', 'Choose a JPEG, PNG or WebP picture.');
      }
      await settings.setLogo(getAuth(req), req.body, clientOf(req).ip);
      res.status(204).end();
    },
  );
  router.delete('/logo', async (req, res) => {
    await settings.setLogo(getAuth(req), null, clientOf(req).ip);
    res.status(204).end();
  });

  router.get('/system', async (req, res) => {
    const [database, disk, usage] = await Promise.all([
      describeDatabase(pool),
      storage.verifyStoragePath(),
      storage.calculateStorageUsage().catch((error: Error) => {
        req.log.error({ reason: error.message }, 'Storage usage could not be calculated');
        return null;
      }),
    ]);
    res.json({
      data: { database, storage: { root: storage.root, ...disk, usage }, move: mover.state },
    });
  });

  router.get('/storage/move', (_req, res) => {
    res.json({ data: { move: mover.state } });
  });
  router.post('/storage/check', async (req, res) => {
    res.json({ data: await mover.check(validate(pathSchema, req.body).path) });
  });
  router.post('/storage/move', async (req, res) => {
    const { path } = validate(pathSchema, req.body);
    await mover.start(getAuth(req), path, clientOf(req).ip);
    res.status(202).json({ data: { move: mover.state } });
  });

  return router;
}

/** Never includes the password. */
async function describeDatabase(pool: pg.Pool) {
  const { host, port, database, user } = pool.options;
  const health = await checkDatabaseHealth(pool);
  const { rows } =
    health.status === 'up'
      ? await pool.query<{ server_version: string }>('SHOW server_version')
      : { rows: [] };
  return {
    host,
    port,
    name: database,
    user,
    status: health.status,
    latencyMs: health.status === 'up' ? health.latencyMs : null,
    version: rows[0]?.server_version ?? null,
    pool: { total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount },
  };
}
