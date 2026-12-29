import { Router } from 'express';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import { idParam, validate } from '../../utils/validate.js';
import { ownedItemRoutes } from '../records/owned-items.routes.js';
import { favouriteSchema, noteSchema, pinSchema } from './notes.schemas.js';
import type { NotesService } from './notes.service.js';

const MAY = { view: 'notes.view', manage: 'notes.manage' } as const;

export function notesRoutes(notes: NotesService): Router {
  const router = Router();
  const view = requirePermission(MAY.view);
  const manage = requirePermission(MAY.manage);
  router.put('/:id/pinned', view, manage, async (req, res) => {
    const { pinned } = validate(pinSchema, req.body);
    await notes.setPinned(getAuth(req), idParam(req), pinned, clientOf(req).ip);
    res.status(204).end();
  });
  router.put('/:id/favourite', view, async (req, res) => {
    const { favourite } = validate(favouriteSchema, req.body);
    await notes.setFavourite(getAuth(req), idParam(req), favourite);
    res.status(204).end();
  });
  router.delete('/:id', view, manage, async (req, res) => {
    await notes.remove(getAuth(req), idParam(req), clientOf(req).ip);
    res.status(204).end();
  });
  router.use(ownedItemRoutes(notes, noteSchema, MAY));
  return router;
}
