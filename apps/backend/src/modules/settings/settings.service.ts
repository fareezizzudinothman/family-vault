import type { ReadStream } from 'node:fs';
import type pg from 'pg';
import type { Logger } from 'pino';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import type { AppConfig } from '../../config/app.config.js';
import { FILE_TYPES } from '../../services/storage/file-type.js';
import type { LocalStorageService } from '../../services/storage/local-storage.service.js';
import { AppError } from '../../utils/app-error.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { AuthContext } from '../auth/auth.types.js';
import { PASSWORD_MIN } from '../auth/password.js';
import { createLogo } from '../members/photo.js';
import { settingsSchema, type Settings } from './settings.schemas.js';

interface Row {
  settings: Partial<Settings>;
  storageRoot: string | null;
  logoKey: string | null;
  version: number;
}

const COLUMNS = 'settings, storage_root AS "storageRoot", logo_key AS "logoKey", version';
const UNDEFINED_TABLE = '42P01';

/**
 * Keeps the settings in memory, so reading them costs nothing. There is only one server
 * process, and every change goes through here.
 */
export class SettingsService {
  current: Settings;
  private row: Pick<Row, 'logoKey' | 'version'> = { logoKey: null, version: 0 };
  private loaded = false;
  private loading: Promise<void> | undefined;

  constructor(
    private readonly pool: pg.Pool,
    private readonly storage: LocalStorageService,
    private readonly defaults: Settings,
    private readonly logger: Logger,
  ) {
    this.current = defaults;
  }

  /**
   * Loads once. A database error is thrown. Before the patch is applied, defaults are used.
   */
  async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    this.loading ??= this.load().finally(() => {
      this.loading = undefined;
    });
    await this.loading;
  }

  private async load(): Promise<void> {
    let row: Row | undefined;
    try {
      row = (await this.pool.query<Row>(`SELECT ${COLUMNS} FROM system_settings`)).rows[0];
    } catch (error) {
      if ((error as { code?: string }).code === UNDEFINED_TABLE) return;
      throw error;
    }
    if (!row) return;
    this.use(row);
    if (row.storageRoot) {
      // An earlier version could move the files. They are not looked for there any more.
      this.logger.error('system_settings.storage_root is set but not used. Set STORAGE_ROOT.');
    }
    this.loaded = true;
  }

  private use(row: Row): void {
    const parsed = settingsSchema.safeParse(merge(this.defaults, row.settings));
    if (!parsed.success) {
      this.logger.error({ issues: parsed.error.issues.length }, 'Saved settings are not valid');
    }
    this.current = parsed.success ? parsed.data : this.defaults;
    this.row = row;
  }

  /** What every page needs, also before login. Nothing in here is private. */
  publicSettings() {
    const { general, modules, security } = this.current;
    return {
      ...general,
      modules,
      passwordMin: security.passwordMin,
      logo: this.row.logoKey ? this.row.version : null,
    };
  }

  get() {
    return { settings: this.current, version: this.row.version };
  }

  async update(auth: AuthContext, version: number, next: Settings, ip: string): Promise<void> {
    const changes = difference(this.current, next);
    await this.save(auth, version, 'settings.updated', changes, ip, 'settings = $2', next);
  }

  async setLogo(auth: AuthContext, data: Buffer | null, ip: string): Promise<void> {
    const key = data
      ? await this.storage.saveFile('attachments', 'webp', await createLogo(data))
      : null;
    const previous = this.row.logoKey;
    try {
      const details = { removed: !data };
      await this.save(auth, null, 'settings.logo_changed', details, ip, 'logo_key = $2', key);
    } catch (error) {
      if (key) await this.storage.deleteFile(key);
      throw error;
    }
    if (previous) {
      await this.storage.deleteFile(previous).catch((error: Error) => {
        this.logger.error({ reason: error.message }, 'The old logo was not removed');
      });
    }
  }

  async getLogo(): Promise<{ stream: ReadStream; size: number }> {
    if (!this.row.logoKey) throw new AppError(404, 'NOT_FOUND', 'There is no logo.');
    return this.storage.getFile(this.row.logoKey);
  }

  /** `assignment` is always a constant from this class, never user input. */
  private async save(
    auth: AuthContext,
    version: number | null,
    action: string,
    details: Record<string, unknown>,
    ip: string,
    assignment: 'settings = $2' | 'logo_key = $2',
    value: unknown,
  ): Promise<void> {
    const row = await withTransaction(this.pool, async (db) => {
      const { rows } = await db.query<Row>(
        `UPDATE system_settings SET ${assignment}, version = version + 1
          WHERE $1::int IS NULL OR version = $1 RETURNING ${COLUMNS}`,
        [version, value],
      );
      if (!rows[0]) {
        throw new AppError(
          409,
          'CHANGED_MEANWHILE',
          'Someone else changed the settings. Reload the page and try again.',
        );
      }
      const { familyId, id: actorId } = auth.user;
      await recordAudit(db, { familyId, actorId, action, details, ip });
      return rows[0];
    });
    this.use(row);
  }
}

export function defaultSettings(config: Pick<AppConfig, 'auth' | 'storage'>): Settings {
  return {
    general: {
      appName: 'Family Vault',
      timezone: 'Asia/Kuala_Lumpur',
      dateFormat: 'auto',
      currency: 'MYR',
      theme: 'system',
    },
    modules: {
      familyTree: true,
      documents: true,
      gallery: true,
      children: true,
      insurance: true,
      vehicles: true,
      property: true,
      inventory: true,
      finances: true,
      contacts: true,
      emergency: true,
      calendar: true,
      reminders: true,
      notes: true,
      subscriptions: true,
    },
    uploads: {
      maxFileSizeMb: Math.min(
        2048,
        Math.max(1, Math.floor(config.storage.maxFileSize / 1024 / 1024)),
      ),
      maxVideoSizeMb: 1024,
      extensions: Object.keys(FILE_TYPES).sort(),
    },
    security: {
      sessionIdleMinutes: Math.max(5, config.auth.sessionIdleMs / 60_000),
      sessionMaxHours: config.auth.sessionMaxMs / 3_600_000,
      passwordMin: PASSWORD_MIN,
    },
  };
}

/** Settings added in a later version are missing in saved rows, so defaults fill them in. */
function merge(defaults: Settings, saved: Partial<Settings>): unknown {
  return Object.fromEntries(
    Object.entries(defaults).map(([name, values]) => [
      name,
      { ...values, ...saved[name as keyof Settings] },
    ]),
  );
}

function difference(before: Settings, after: Settings): Record<string, unknown> {
  const changes: Record<string, unknown> = {};
  for (const section of Object.keys(after) as (keyof Settings)[]) {
    const old = before[section] as Record<string, unknown>;
    for (const [name, to] of Object.entries(after[section])) {
      const from = old[name];
      if (JSON.stringify(from) !== JSON.stringify(to)) {
        changes[name] = { from: String(from), to: String(to) };
      }
    }
  }
  return changes;
}

/** Today's date, `YYYY-MM-DD`, where the family lives, plus some days. */
export function todayIn(timezone: string, plusDays = 0): string {
  const today = new Date().toLocaleDateString('sv', { timeZone: timezone });
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + plusDays);
  return date.toISOString().slice(0, 10);
}
