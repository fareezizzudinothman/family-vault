import { Router } from 'express';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import { idParam, validate } from '../../utils/validate.js';
import * as schemas from './children.schemas.js';
import type { ChildrenService } from './children.service.js';

export function childrenRoutes(children: ChildrenService): Router {
  const router = Router();
  const view = requirePermission('children.view');
  const manage = requirePermission('children.manage');

  router.get('/', view, async (req, res) => {
    const list = await children.list(getAuth(req), req.query.archived === 'true');
    res.json({ data: { children: list } });
  });
  router.post('/', view, manage, async (req, res) => {
    const { memberId } = validate(schemas.addSchema, req.body);
    await children.add(getAuth(req), memberId, clientOf(req).ip);
    res.status(201).json({ data: { id: memberId } });
  });
  router.get('/:id', view, async (req, res) => {
    res.json({ data: { child: await children.get(getAuth(req), idParam(req)) } });
  });
  router.put('/:id', view, manage, async (req, res) => {
    const { version } = validate(schemas.versionSchema, req.body);
    const input = validate(schemas.childSchema, req.body);
    await children.update(getAuth(req), idParam(req), version, input, clientOf(req).ip);
    res.status(204).end();
  });
  router.post('/:id/archive', view, manage, async (req, res) => {
    await children.setArchived(getAuth(req), idParam(req), true, clientOf(req).ip);
    res.status(204).end();
  });
  router.post('/:id/restore', view, manage, async (req, res) => {
    await children.setArchived(getAuth(req), idParam(req), false, clientOf(req).ip);
    res.status(204).end();
  });

  for (const name of schemas.RECORD_TYPE_NAMES) {
    const { permission, item } = schemas.recordType(name);
    const see = requirePermission(permission);
    router.post(`/:id/${name}`, view, manage, see, async (req, res) => {
      const input = validate(item, req.body);
      const id = await children.addRecord(
        getAuth(req),
        idParam(req),
        name,
        input,
        clientOf(req).ip,
      );
      res.status(201).json({ data: { id } });
    });
    router.put(`/:id/${name}/:recordId`, view, manage, see, async (req, res) => {
      const { version } = validate(schemas.versionSchema, req.body);
      const input = validate(item, req.body);
      const recordId = idParam(req, 'recordId');
      await children.updateRecord(
        getAuth(req),
        idParam(req),
        name,
        recordId,
        version,
        input,
        clientOf(req).ip,
      );
      res.status(204).end();
    });
    router.delete(`/:id/${name}/:recordId`, view, manage, see, async (req, res) => {
      const recordId = idParam(req, 'recordId');
      await children.deleteRecord(getAuth(req), idParam(req), name, recordId, clientOf(req).ip);
      res.status(204).end();
    });
  }

  return router;
}
