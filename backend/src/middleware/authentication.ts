import type { Request, RequestHandler } from 'express';
import type { AuthService } from '../modules/auth/auth.service.js';
import type { AuthContext } from '../modules/auth/auth.types.js';
import type { SessionCookie } from '../modules/auth/session-cookie.js';
import { AppError } from '../utils/app-error.js';

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}

/** Sets `req.auth` when the request carries a valid session. Does not block anything. */
export function loadSession(service: AuthService, cookie: SessionCookie): RequestHandler {
  return async (req, _res, next) => {
    const token = cookie.read(req);
    if (token) req.auth = await service.authenticate(token);
    next();
  };
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  getAuth(req);
  next();
};

/** The signed-in user, or a 401 error. */
export function getAuth(req: Request): AuthContext {
  if (!req.auth) throw new AppError(401, 'NOT_LOGGED_IN', 'Please log in.');
  return req.auth;
}
