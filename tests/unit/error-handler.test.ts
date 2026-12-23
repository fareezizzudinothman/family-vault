import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../../backend/src/middleware/error-handler.js';
import { requestLogger } from '../../backend/src/middleware/request-logger.js';
import { AppError } from '../../backend/src/utils/app-error.js';
import { createLogger } from '../../backend/src/utils/logger.js';

function appThatThrows(error: unknown) {
  const logs: string[] = [];
  const app = express();
  app.use(requestLogger(createLogger('info', { write: (line: string) => void logs.push(line) })));
  app.use(express.json({ limit: 100 }));
  app.use(() => {
    throw error;
  });
  app.use(errorHandler);
  return { app, logs };
}

describe('errorHandler', () => {
  it('returns expected errors with their code and the request ID', async () => {
    const { app } = appThatThrows(new AppError(409, 'DUPLICATE', 'Already exists.'));
    const response = await request(app).get('/');
    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: 'DUPLICATE',
        message: 'Already exists.',
        requestId: response.headers['x-request-id'],
      },
    });
  });

  it('hides unexpected errors from the client but logs them', async () => {
    const { app, logs } = appThatThrows(new Error('relation "secret_table" does not exist'));
    const response = await request(app).get('/');
    expect(response.status).toBe(500);
    expect(response.text).not.toContain('secret_table');
    expect(logs.join()).toContain('secret_table');
  });

  it('handles malformed and oversized JSON without echoing it', async () => {
    const { app } = appThatThrows(new Error('not reached'));
    const send = (body: string) =>
      request(app).post('/').set('Content-Type', 'application/json').send(body);

    const malformed = await send('{"name": private');
    expect(malformed.status).toBe(400);
    expect(malformed.text).not.toContain('private');
    expect((await send(JSON.stringify({ a: 'x'.repeat(200) }))).status).toBe(413);
  });
});
