import { Router } from 'express';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import { idParam, validate } from '../../utils/validate.js';
import * as schemas from './vehicles.schemas.js';
import type { VehiclesService } from './vehicles.service.js';

export function vehiclesRoutes(vehicles: VehiclesService): Router {
  const router = Router();
  const view = requirePermission('vehicles.view');
  const manage = requirePermission('vehicles.manage');

  router.get('/', view, async (req, res) => {
    res.json({ data: { vehicles: await vehicles.list(getAuth(req)) } });
  });
  router.post('/', view, manage, async (req, res) => {
    const input = validate(schemas.vehicleSchema, req.body);
    const id = await vehicles.create(getAuth(req), input, clientOf(req).ip);
    res.status(201).json({ data: { id } });
  });
  router.get('/:id', view, async (req, res) => {
    res.json({ data: { vehicle: await vehicles.get(getAuth(req), idParam(req)) } });
  });
  router.put('/:id', view, manage, async (req, res) => {
    const { version } = validate(schemas.versionSchema, req.body);
    const input = validate(schemas.vehicleSchema, req.body);
    await vehicles.update(getAuth(req), idParam(req), version, input, clientOf(req).ip);
    res.status(204).end();
  });
  router.post('/:id/sold', view, manage, async (req, res) => {
    await vehicles.setArchived(getAuth(req), idParam(req), true, clientOf(req).ip);
    res.status(204).end();
  });
  router.post('/:id/restore', view, manage, async (req, res) => {
    await vehicles.setArchived(getAuth(req), idParam(req), false, clientOf(req).ip);
    res.status(204).end();
  });

  for (const name of schemas.RECORD_TYPE_NAMES) {
    const { item } = schemas.RECORD_TYPES[name];
    router.post(`/:id/${name}`, view, manage, async (req, res) => {
      const input = validate<Record<string, unknown>>(item, req.body);
      const { ip } = clientOf(req);
      const id = await vehicles.addRecord(getAuth(req), idParam(req), name, input, ip);
      res.status(201).json({ data: { id } });
    });
    router.put(`/:id/${name}/:recordId`, view, manage, async (req, res) => {
      const { version } = validate(schemas.versionSchema, req.body);
      const input = validate<Record<string, unknown>>(item, req.body);
      const recordId = idParam(req, 'recordId');
      const { ip } = clientOf(req);
      const id = idParam(req);
      await vehicles.updateRecord(getAuth(req), id, name, recordId, version, input, ip);
      res.status(204).end();
    });
    router.delete(`/:id/${name}/:recordId`, view, manage, async (req, res) => {
      const recordId = idParam(req, 'recordId');
      await vehicles.deleteRecord(getAuth(req), idParam(req), name, recordId, clientOf(req).ip);
      res.status(204).end();
    });
  }

  return router;
}
