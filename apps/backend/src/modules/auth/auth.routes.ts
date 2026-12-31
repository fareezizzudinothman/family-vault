import { Router } from 'express';
import { clientOf, getAuth, requireAuth } from '../../middleware/authentication.js';
import { idParam, validate } from '../../utils/validate.js';
import * as schemas from './auth.schemas.js';
import type { AuthService } from './auth.service.js';
import type { SessionCookie } from './session-cookie.js';

export function authRoutes(service: AuthService, cookie: SessionCookie): Router {
  const router = Router();

  router.get('/session', (req, res) => {
    res.json({ data: { user: req.auth?.user ?? null } });
  });

  router.post('/login', async (req, res) => {
    const { login, password } = validate(schemas.loginSchema, req.body);
    const result = await service.login(login, password, clientOf(req));
    cookie.write(res, result.session);
    res.json({
      data: result.mfaRequired ? { mfaRequired: true } : { mfaRequired: false, user: result.user },
    });
  });

  router.post('/login/mfa', async (req, res) => {
    const { code } = validate(schemas.codeSchema, req.body);
    const { session, user } = await service.completeMfa(cookie.read(req), code, clientOf(req));
    cookie.write(res, session);
    res.json({ data: { user } });
  });

  router.post('/logout', async (req, res) => {
    const token = cookie.read(req);
    if (token) await service.logout(token, req.auth, clientOf(req));
    cookie.clear(res);
    res.status(204).end();
  });

  router.post('/password/forgot', (req, res) => {
    const { login } = validate(schemas.forgotSchema, req.body);
    // Not awaited: the response must look and take the same whether or not the account exists.
    service.requestPasswordReset(login).catch((error: Error) => {
      req.log.error({ reason: error.message }, 'Password reset email failed');
    });
    res.status(202).json({ data: { accepted: true } });
  });

  router.post('/password/reset', async (req, res) => {
    const { token, password } = validate(schemas.resetSchema, req.body);
    await service.resetPassword(token, password, clientOf(req));
    cookie.clear(res);
    res.status(204).end();
  });

  router.use(requireAuth);

  router.get('/sessions', async (req, res) => {
    res.json({ data: { sessions: await service.listSessions(getAuth(req)) } });
  });

  router.delete('/sessions/:id', async (req, res) => {
    await service.endSession(getAuth(req), idParam(req));
    res.status(204).end();
  });

  router.put('/username', async (req, res) => {
    const { username } = validate(schemas.changeUsernameSchema, req.body);
    await service.changeUsername(getAuth(req), username, clientOf(req));
    res.json({ data: { username } });
  });

  router.post('/password/change', async (req, res) => {
    const input = validate(schemas.changePasswordSchema, req.body);
    await service.changePassword(
      getAuth(req),
      input.currentPassword,
      input.newPassword,
      clientOf(req),
    );
    res.status(204).end();
  });

  router.post('/mfa/setup', async (req, res) => {
    const { password } = validate(schemas.passwordSchema, req.body);
    res.json({ data: await service.beginMfaSetup(getAuth(req), password, clientOf(req)) });
  });

  router.post('/mfa/confirm', async (req, res) => {
    const { code } = validate(schemas.codeSchema, req.body);
    const recoveryCodes = await service.confirmMfaSetup(getAuth(req), code, clientOf(req));
    res.json({ data: { recoveryCodes } });
  });

  router.post('/mfa/disable', async (req, res) => {
    const { password } = validate(schemas.passwordSchema, req.body);
    await service.disableMfa(getAuth(req), password, clientOf(req));
    res.status(204).end();
  });

  return router;
}
