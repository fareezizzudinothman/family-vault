import { Router } from 'express';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import { idParam } from '../../utils/validate.js';
import { ownedItemRoutes } from '../records/owned-items.routes.js';
import { emergencySchema } from './emergency.schemas.js';
import type { EmergencyService } from './emergency.service.js';

const MAY = { view: 'emergency.view', manage: 'emergency.manage' } as const;

export function emergencyRoutes(emergency: EmergencyService): Router {
  const router = Router();
  const view = requirePermission(MAY.view);
  // These two come before the shared ones: the list must not contain health information, and
  // opening a profile must be logged.
  router.get('/', view, async (req, res) => {
    res.json({ data: { people: await emergency.people(getAuth(req)) } });
  });
  router.get('/:id', view, async (req, res) => {
    const item = await emergency.open(getAuth(req), idParam(req), clientOf(req).ip);
    res.json({ data: { item } });
  });
  router.use(ownedItemRoutes(emergency, emergencySchema, MAY));
  return router;
}
