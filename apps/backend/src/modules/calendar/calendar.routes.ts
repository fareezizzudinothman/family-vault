import { Router } from 'express';
import { getAuth, requirePermission } from '../../middleware/authentication.js';
import { validate } from '../../utils/validate.js';
import { ownedItemRoutes } from '../records/owned-items.routes.js';
import { eventSchema, rangeSchema } from './calendar.schemas.js';
import type { CalendarService } from './calendar.service.js';

const MAY = { view: 'calendar.view', manage: 'calendar.manage' } as const;

export function calendarRoutes(calendar: CalendarService): Router {
  const router = Router();
  router.get('/', requirePermission(MAY.view), async (req, res) => {
    const { from, to } = validate(rangeSchema, req.query);
    res.json({ data: await calendar.overview(getAuth(req), from, to) });
  });
  router.use('/events', ownedItemRoutes(calendar, eventSchema, MAY));
  return router;
}
