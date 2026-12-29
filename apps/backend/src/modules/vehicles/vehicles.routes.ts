import { Router } from 'express';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import { idParam, validate } from '../../utils/validate.js';
import { versionSchema } from '../records/owned-records.js';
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
    const { version } = validate(versionSchema, req.body);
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

  vehicles.records.addRoutes(router, view, manage);

  return router;
}
