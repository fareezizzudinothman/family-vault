import { Router } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { getAuth, requirePermission } from '../../middleware/authentication.js';
import { validate } from '../../utils/validate.js';
import { listAudit } from './audit.repository.js';

const PAGE_SIZE = 50;
const querySchema = z.object({
  before: z
    .string()
    .regex(/^\d{1,18}$/)
    .optional(),
  category: z
    .string()
    .regex(/^[a-z_]{1,40}$/)
    .optional(),
});

export function auditRoutes(pool: pg.Pool): Router {
  const router = Router();
  router.get('/', requirePermission('audit.view'), async (req, res) => {
    const filter = validate(querySchema, req.query);
    const { familyId } = getAuth(req).user;
    const rows = await listAudit(pool, familyId, { ...filter, limit: PAGE_SIZE + 1 });
    const entries = rows.slice(0, PAGE_SIZE);
    res.json({ data: { entries, next: rows.length > PAGE_SIZE ? entries.at(-1)!.id : null } });
  });
  return router;
}
