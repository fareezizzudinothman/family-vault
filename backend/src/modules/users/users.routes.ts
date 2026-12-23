import { Router } from 'express';
import { z } from 'zod';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import { idParam, validate } from '../../utils/validate.js';
import type { AuthService } from '../auth/auth.service.js';
import { ALL_PERMISSIONS, canManageRole, PERMISSIONS, ROLES } from './permissions.js';
import type { UsersService } from './users.service.js';

const name = z.string().trim().min(1, 'Enter a name.').max(100, 'Use at most 100 characters.');
const updateSchema = z.strictObject({
  displayName: name.optional(),
  role: z.enum(ROLES).optional(),
  isActive: z.boolean().optional(),
});
const permissionsSchema = z.object({
  permissions: z.partialRecord(z.enum(ALL_PERMISSIONS), z.boolean().nullable()),
});

export function usersRoutes(users: UsersService, authService: AuthService): Router {
  const router = Router();
  const manage = requirePermission('users.manage');

  router.get('/', requirePermission('users.view'), async (req, res) => {
    const auth = getAuth(req);
    res.json({
      data: {
        users: await users.list(auth),
        assignableRoles: ROLES.filter((role) => canManageRole(auth.user.role, role)),
        permissions: PERMISSIONS,
      },
    });
  });

  router.get('/:id', requirePermission('users.view'), async (req, res) => {
    res.json({ data: { user: await users.get(getAuth(req), idParam(req)) } });
  });

  router.patch('/:id', manage, async (req, res) => {
    const change = validate(updateSchema, req.body);
    const user = await users.update(getAuth(req), idParam(req), change, clientOf(req).ip);
    res.json({ data: { user } });
  });

  router.put('/:id/permissions', requirePermission('users.permissions'), async (req, res) => {
    const { permissions } = validate(permissionsSchema, req.body);
    const ip = clientOf(req).ip;
    const user = await users.setPermissions(getAuth(req), idParam(req), permissions, ip);
    res.json({ data: { user } });
  });

  router.post('/:id/logout', manage, async (req, res) => {
    await users.logoutEverywhere(getAuth(req), idParam(req), clientOf(req).ip);
    res.status(204).end();
  });

  router.post('/:id/password-reset', manage, async (req, res) => {
    const user = await users.getManageable(getAuth(req), idParam(req));
    await authService.requestPasswordReset(user.email);
    res.status(202).json({ data: { accepted: true } });
  });

  return router;
}

export function familyRoutes(users: UsersService): Router {
  const router = Router();
  router.patch('/', requirePermission('family.manage'), async (req, res) => {
    const input = validate(z.object({ name }), req.body);
    await users.renameFamily(getAuth(req), input.name, clientOf(req).ip);
    res.status(204).end();
  });
  return router;
}
