import { pipeline } from 'node:stream/promises';
import express, { Router } from 'express';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import { AppError } from '../../utils/app-error.js';
import { idParam, validate } from '../../utils/validate.js';
import * as schemas from './members.schemas.js';
import type { MembersService } from './members.service.js';
import { PHOTO_MAX_BYTES, PHOTO_TYPES } from './photo.js';

export function membersRoutes(members: MembersService): Router {
  const router = Router();
  const view = requirePermission('members.view');
  const manage = requirePermission('members.manage');

  router.get('/', view, async (req, res) => {
    const list = await members.list(getAuth(req), req.query.archived === 'true');
    res.json({ data: { members: list } });
  });

  router.get('/tree', view, async (req, res) => {
    res.json({ data: await members.tree(getAuth(req)) });
  });

  router.get('/:id', view, async (req, res) => {
    res.json({ data: { member: await members.get(getAuth(req), idParam(req)) } });
  });

  router.post('/', manage, async (req, res) => {
    const input = validate(schemas.memberSchema, req.body);
    const id = await members.create(getAuth(req), input, clientOf(req).ip);
    res.status(201).json({ data: { id } });
  });

  router.put('/:id', manage, async (req, res) => {
    const { version } = validate(schemas.versionSchema, req.body);
    const input = validate(schemas.memberSchema, req.body);
    await members.update(getAuth(req), idParam(req), version, input, clientOf(req).ip);
    res.status(204).end();
  });

  for (const name of schemas.LIST_NAMES) {
    const guards = [view, requirePermission(schemas.LISTS[name].permission)];
    router.put(`/:id/${name}`, guards, async (req: express.Request, res: express.Response) => {
      const { version, items } = validate(schemas.listSchema(name), req.body);
      await members.updateList(getAuth(req), idParam(req), name, version, items, clientOf(req).ip);
      res.status(204).end();
    });
  }

  router.post('/:id/archive', manage, async (req, res) => {
    await members.setArchived(getAuth(req), idParam(req), true, clientOf(req).ip);
    res.status(204).end();
  });
  router.post('/:id/restore', manage, async (req, res) => {
    await members.setArchived(getAuth(req), idParam(req), false, clientOf(req).ip);
    res.status(204).end();
  });

  router.get('/:id/photo', view, async (req, res) => {
    const { stream, size } = await members.getPhoto(getAuth(req), idParam(req));
    res.set({ 'Content-Type': 'image/webp', 'Content-Length': String(size) });
    await pipeline(stream, res);
  });
  router.put(
    '/:id/photo',
    manage,
    express.raw({ type: PHOTO_TYPES, limit: PHOTO_MAX_BYTES }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body)) {
        throw new AppError(415, 'INVALID_PHOTO', 'Choose a JPEG, PNG or WebP photo.');
      }
      await members.setPhoto(getAuth(req), idParam(req), req.body, clientOf(req).ip);
      res.status(204).end();
    },
  );
  router.delete('/:id/photo', manage, async (req, res) => {
    await members.removePhoto(getAuth(req), idParam(req), clientOf(req).ip);
    res.status(204).end();
  });

  router.post('/:id/relationships', manage, async (req, res) => {
    const input = validate(schemas.relationshipSchema, req.body);
    await members.addRelationship(getAuth(req), idParam(req), input, clientOf(req).ip);
    res.status(201).json({ data: { created: true } });
  });
  router.delete('/:id/relationships/:relationshipId', manage, async (req, res) => {
    const relationshipId = idParam(req, 'relationshipId');
    await members.removeRelationship(getAuth(req), idParam(req), relationshipId, clientOf(req).ip);
    res.status(204).end();
  });

  router.post('/:id/events', manage, async (req, res) => {
    const input = validate(schemas.eventSchema, req.body);
    await members.addEvent(getAuth(req), idParam(req), input, clientOf(req).ip);
    res.status(201).json({ data: { created: true } });
  });
  router.delete('/:id/events/:eventId', manage, async (req, res) => {
    await members.removeEvent(
      getAuth(req),
      idParam(req),
      idParam(req, 'eventId'),
      clientOf(req).ip,
    );
    res.status(204).end();
  });

  return router;
}
