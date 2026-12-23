import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../helpers/app.js';

let current: Awaited<ReturnType<typeof createTestApp>>;
afterEach(() => current.close());

describe('health API', () => {
  it('reports ready when database and storage work', async () => {
    current = await createTestApp();
    const response = await request(current.app).get('/api/health/ready');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: { status: 'up', checks: { database: 'up', storage: 'up' } },
    });
  });

  it('returns 503 when the database is unreachable, but stays alive', async () => {
    current = await createTestApp({ database: { port: 1 } });
    const ready = await request(current.app).get('/api/health/ready');
    expect(ready.status).toBe(503);
    expect(ready.body).toEqual({
      data: { status: 'down', checks: { database: 'down', storage: 'up' } },
    });
    expect((await request(current.app).get('/api/health/live')).status).toBe(200);
  });

  it('returns 503 when storage is missing, logging the cause without exposing it', async () => {
    current = await createTestApp({ storageRoot: '/nonexistent/vault' });
    const response = await request(current.app).get('/api/health/ready');
    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      data: { status: 'down', checks: { database: 'up', storage: 'down' } },
    });
    expect(current.logs.join()).toContain('ENOENT');
  });
});
