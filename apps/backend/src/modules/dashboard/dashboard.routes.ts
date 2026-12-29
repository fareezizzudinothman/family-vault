import { Router } from 'express';
import type pg from 'pg';
import type { Services } from '../../services.js';
import { getAuth, requireAuth } from '../../middleware/authentication.js';
import { listAudit } from '../audit/audit.repository.js';
import { flatten } from '../calendar/dates.service.js';
import type { SettingsService } from '../settings/settings.service.js';
import { todayIn } from '../settings/settings.service.js';
import type { Permission } from '../users/permissions.js';
import * as repository from './dashboard.repository.js';

const BIRTHDAY_DAYS = 60;
const EVENT_DAYS = 30;
const EXPIRY_DAYS = 90;
const ITEMS = 5;

/** Each part is included only if this person may see it. Missing parts are left out. */
export function dashboardRoutes(
  pool: pg.Pool,
  { dates, calendar, gallery, notes }: Pick<Services, 'dates' | 'calendar' | 'gallery' | 'notes'>,
  settings: SettingsService,
): Router {
  const router = Router();
  router.get('/', requireAuth, async (req, res) => {
    const auth = getAuth(req);
    const { familyId, permissions } = auth.user;
    const { modules, general } = settings.current;
    const may = (permission: Permission) => permissions.includes(permission);
    const today = todayIn(general.timezone);

    const [parts, members, media, events, pinned, activity] = await Promise.all([
      dates.parts(auth, todayIn(general.timezone, EXPIRY_DAYS), ITEMS),
      may('members.view')
        ? repository.memberSummary(pool, familyId, today, BIRTHDAY_DAYS, ITEMS)
        : undefined,
      may('gallery.view') && modules.gallery ? gallery.summary(auth, 6) : undefined,
      may('calendar.view') && modules.calendar
        ? calendar.between(auth, today, todayIn(general.timezone, EVENT_DAYS))
        : undefined,
      may('notes.view') && modules.notes ? notes.pinned(auth, ITEMS) : undefined,
      may('audit.view') ? listAudit(pool, familyId, { limit: ITEMS }) : undefined,
    ]);
    const seesDates = Object.values(parts).some((part) => part !== undefined);
    res.json({
      data: {
        ...parts,
        /** The dates of all parts, or nothing for someone who sees none of them. */
        due: seesDates ? flatten(parts) : undefined,
        members,
        gallery: media,
        events: events?.slice(0, ITEMS),
        /** Notes that somebody pinned. */
        notes: pinned,
        activity,
      },
    });
  });
  return router;
}
