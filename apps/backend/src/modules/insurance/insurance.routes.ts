import { Router } from 'express';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import { idParam, validate } from '../../utils/validate.js';
import { versionSchema } from '../records/owned-records.js';
import * as schemas from './insurance.schemas.js';
import type { InsuranceService } from './insurance.service.js';

export function insuranceRoutes(insurance: InsuranceService): Router {
  const router = Router();
  const view = requirePermission('insurance.view');
  const manage = requirePermission('insurance.manage');

  router.get('/', view, async (req, res) => {
    res.json({ data: await insurance.overview(getAuth(req)) });
  });
  router.post('/', view, manage, async (req, res) => {
    const input = validate(schemas.policySchema, req.body);
    const id = await insurance.create(getAuth(req), input, clientOf(req).ip);
    res.status(201).json({ data: { id } });
  });
  router.get('/:id', view, async (req, res) => {
    res.json({ data: { policy: await insurance.get(getAuth(req), idParam(req)) } });
  });
  router.put('/:id', view, manage, async (req, res) => {
    const { version } = validate(versionSchema, req.body);
    const input = validate(schemas.policySchema, req.body);
    await insurance.update(getAuth(req), idParam(req), version, input, clientOf(req).ip);
    res.status(204).end();
  });
  router.post('/:id/end', view, manage, async (req, res) => {
    await insurance.setArchived(getAuth(req), idParam(req), true, clientOf(req).ip);
    res.status(204).end();
  });
  router.post('/:id/restore', view, manage, async (req, res) => {
    await insurance.setArchived(getAuth(req), idParam(req), false, clientOf(req).ip);
    res.status(204).end();
  });

  insurance.records.addRoutes(router, view, manage);

  return router;
}
