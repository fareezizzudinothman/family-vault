import { Router } from 'express';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import { idParam, validate } from '../../utils/validate.js';
import { ownedItemRoutes } from '../records/owned-items.routes.js';
import { contactSchema, favouriteSchema } from './contacts.schemas.js';
import type { ContactsService } from './contacts.service.js';

const MAY = { view: 'contacts.view', manage: 'contacts.manage' } as const;

export function contactsRoutes(contacts: ContactsService): Router {
  const router = Router();
  const view = requirePermission(MAY.view);
  router.get('/elsewhere', view, async (req, res) => {
    res.json({ data: { contacts: await contacts.elsewhere(getAuth(req)) } });
  });
  router.put('/:id/favourite', view, requirePermission(MAY.manage), async (req, res) => {
    const { favourite } = validate(favouriteSchema, req.body);
    await contacts.setFavourite(getAuth(req), idParam(req), favourite, clientOf(req).ip);
    res.status(204).end();
  });
  router.use(ownedItemRoutes(contacts, contactSchema, MAY));
  return router;
}
