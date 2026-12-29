import { Router } from 'express';
import type { z } from 'zod';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import { idParam, validate } from '../../utils/validate.js';
import { versionSchema } from '../records/owned-records.js';
import type { OwnedItems } from './owned-items.js';
import { photosSchema } from './property.schemas.js';

/** The same routes for properties and for assets. */
export function ownedItemRoutes<
  Row extends { id: string; archived: boolean },
  In extends { documentIds: string[]; [field: string]: unknown },
  RecordName extends string,
>(items: OwnedItems<Row, In, RecordName>, schema: z.ZodType<In>): Router {
  const router = Router();
  const view = requirePermission('property.view');
  const manage = requirePermission('property.manage');

  router.get('/', view, async (req, res) => {
    res.json({ data: { items: await items.list(getAuth(req)) } });
  });
  router.post('/', view, manage, async (req, res) => {
    const input = validate(schema, req.body);
    const id = await items.create(getAuth(req), input, clientOf(req).ip);
    res.status(201).json({ data: { id } });
  });
  router.get('/:id', view, async (req, res) => {
    res.json({ data: { item: await items.get(getAuth(req), idParam(req)) } });
  });
  router.put('/:id', view, manage, async (req, res) => {
    const { version } = validate(versionSchema, req.body);
    const input = validate(schema, req.body);
    await items.update(getAuth(req), idParam(req), version, input, clientOf(req).ip);
    res.status(204).end();
  });
  router.put('/:id/photos', view, manage, async (req, res) => {
    const { mediaIds } = validate(photosSchema, req.body);
    await items.setPhotos(getAuth(req), idParam(req), mediaIds, clientOf(req).ip);
    res.status(204).end();
  });
  router.post('/:id/archive', view, manage, async (req, res) => {
    await items.setArchived(getAuth(req), idParam(req), true, clientOf(req).ip);
    res.status(204).end();
  });
  router.post('/:id/restore', view, manage, async (req, res) => {
    await items.setArchived(getAuth(req), idParam(req), false, clientOf(req).ip);
    res.status(204).end();
  });
  items.records.addRoutes(router, view, manage);

  return router;
}
