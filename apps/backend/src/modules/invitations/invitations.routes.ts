import { Router } from 'express';
import { z } from 'zod';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import { idParam, validate } from '../../utils/validate.js';
import { emailSchema, newUserSchema, passwordSchema } from '../auth/auth.schemas.js';
import { ROLES } from '../users/permissions.js';
import type { InvitationsService } from './invitations.service.js';

const token = z.string().min(1).max(100);
const createSchema = z.object({ email: emailSchema, role: z.enum(ROLES) });
const acceptSchema = z.object({
  token,
  username: newUserSchema.shape.username,
  displayName: newUserSchema.shape.displayName,
  password: passwordSchema.shape.password,
});

export function invitationsRoutes(service: InvitationsService): Router {
  const router = Router();

  // The person being invited has no account yet: the secret link is the authorization.
  router.post('/lookup', async (req, res) => {
    const input = validate(z.object({ token }), req.body);
    res.json({ data: await service.lookup(input.token) });
  });
  router.post('/accept', async (req, res) => {
    await service.accept(validate(acceptSchema, req.body), clientOf(req).ip);
    res.status(201).json({ data: { created: true } });
  });

  router.use(requirePermission('users.manage'));

  router.get('/', async (req, res) => {
    res.json({ data: { invitations: await service.list(getAuth(req)) } });
  });
  router.post('/', async (req, res) => {
    const input = validate(createSchema, req.body);
    res.status(201).json({ data: await service.create(getAuth(req), input, clientOf(req).ip) });
  });
  router.delete('/:id', async (req, res) => {
    await service.revoke(getAuth(req), idParam(req), clientOf(req).ip);
    res.status(204).end();
  });
  return router;
}
