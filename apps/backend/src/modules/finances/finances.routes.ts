import { Router } from 'express';
import { getAuth, requirePermission } from '../../middleware/authentication.js';
import { ownedItemRoutes } from '../records/owned-items.routes.js';
import { commitmentSchema, loanSchema, savingSchema } from './finances.schemas.js';
import type { FinancesService } from './finances.service.js';

const MAY = { view: 'finances.view', manage: 'finances.manage' } as const;

export function financesRoutes(finances: FinancesService): Router {
  const router = Router();
  router.get('/', requirePermission(MAY.view), async (req, res) => {
    res.json({ data: await finances.overview(getAuth(req)) });
  });
  router.use('/savings', ownedItemRoutes(finances.savings, savingSchema, MAY));
  router.use('/loans', ownedItemRoutes(finances.loans, loanSchema, MAY));
  router.use('/commitments', ownedItemRoutes(finances.commitments, commitmentSchema, MAY));
  return router;
}
