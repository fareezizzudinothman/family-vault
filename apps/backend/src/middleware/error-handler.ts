import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../utils/app-error.js';

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', 'Not found.'));
};

/** Body parser and router errors carry a 4xx `status`; their messages may echo input. */
function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 413) return new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request is too large.');
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new AppError(status, 'BAD_REQUEST', 'The request could not be understood.');
  }
  return new AppError(500, 'INTERNAL_ERROR', 'Something went wrong on the server.');
}

// Express recognises error handlers by their four parameters.
export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  const appError = toAppError(error);
  if (appError.status >= 500) req.log.error({ err: error }, 'Request failed');
  if (res.headersSent) {
    next(error);
    return;
  }
  res.status(appError.status).json({
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.fields && { fields: appError.fields }),
      requestId: req.id,
    },
  });
};
