import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../helpers/app.js';

let test: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  test = await createTestApp();
});
afterAll(() => test.close());

describe('HTTP security', () => {
  it('sends security headers on pages and API responses', async () => {
    for (const url of ['/', '/api/health/live']) {
      const { headers } = await request(test.app).get(url);
      expect(headers['content-security-policy']).toContain("default-src 'self'");
      expect(headers['content-security-policy']).not.toContain('unsafe');
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['x-frame-options']).toBe('DENY');
      expect(headers['referrer-policy']).toBe('no-referrer');
      expect(headers['x-powered-by']).toBeUndefined();
    }
  });

  it('forbids caching of API responses', async () => {
    const response = await request(test.app).get('/api/health/live');
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it.each([
    '/.env',
    '/src/../../../.env',
    '/src/%2e%2e/%2e%2e/%2e%2e/.env',
    '/..%2f..%2f..%2f.env',
    '/src/..%5c..%5c..%5c.env',
    '/package.json',
    '/storage/.gitkeep',
    '/src/%2e%2e/%2e%2e/%2e%2e/storage/.gitkeep',
    '/src/%2e%2e/%2e%2e/backend/src/app.ts',
    '/apps/backend/src/app.ts',
    '/api/unknown',
  ])('does not serve %s', async (url) => {
    const response = await request(test.app).get(url);
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    expect(response.text).not.toMatch(/DB_|family-vault"/);
  });

  it('keeps cookies, credentials and query strings out of the logs', async () => {
    await request(test.app)
      .get('/api/health/live?search=private-term')
      .set('Cookie', 'session=private-cookie')
      .set('Authorization', 'Bearer private-token');
    expect(test.logs.join()).toContain('/api/health/live');
    expect(test.logs.join()).not.toContain('private-');
  });

  it('limits repeated API requests', async () => {
    const limited = await createTestApp({ apiRateLimit: 2 });
    const statuses = [];
    for (let i = 0; i < 3; i++) {
      statuses.push((await request(limited.app).get('/api/health/live')).status);
    }
    expect(statuses).toEqual([200, 200, 429]);
    await limited.close();
  });
});
