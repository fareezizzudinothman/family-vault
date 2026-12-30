import type { Request, RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { AppError } from '../utils/app-error.js';

export function securityHeaders(): RequestHandler {
  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        // Reading one frame of a chosen video, before it is uploaded.
        mediaSrc: ["'self'", 'blob:'],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    // The same as frameAncestors, for old browsers.
    xFrameOptions: { action: 'deny' },
    referrerPolicy: { policy: 'no-referrer' },
  });
}

/** One gallery page loads dozens of pictures, and adding photos sends one request each. */
const isPicture = (req: Request) =>
  (req.method === 'GET' && /^\/gallery\/[^/]+\/(thumbnail|preview|original)$/.test(req.path)) ||
  (req.method === 'POST' && req.path === '/gallery');
const PICTURE_FACTOR = 10;

/**
 * General limit per client IP. Pictures are counted separately, with a higher limit.
 * Logging in has its own, stricter limits.
 */
export function apiRateLimiter(limitPerMinute: number): RequestHandler[] {
  return [
    limiter(limitPerMinute, isPicture),
    limiter(limitPerMinute * PICTURE_FACTOR, (req) => !isPicture(req)),
  ];
}

function limiter(limit: number, skip: (req: Request) => boolean): RequestHandler {
  return rateLimit({
    windowMs: 60_000,
    limit,
    skip,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'RATE_LIMITED', 'Too many requests. Please try again shortly.'));
    },
  });
}

/** API responses may hold private data, so browsers and proxies must not keep them. */
export const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
};
