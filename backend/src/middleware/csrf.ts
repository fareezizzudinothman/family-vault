import type { RequestHandler } from 'express';
import { AppError } from '../utils/app-error.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Rejects changes requested by other websites. Works together with the SameSite=Strict
 * session cookie. Browsers set these headers themselves and pages cannot fake them.
 */
export const rejectCrossSite: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }
  const site = req.get('Sec-Fetch-Site');
  const origin = req.get('Origin');
  // Without either header the caller is not a browser, so there is no victim's cookie to abuse.
  const allowed = site ? site === 'same-origin' : !origin || hostOf(origin) === req.host;
  next(allowed ? undefined : new AppError(403, 'CROSS_SITE', 'This request was not allowed.'));
};

function hostOf(origin: string): string | undefined {
  return URL.canParse(origin) ? new URL(origin).host : undefined;
}
