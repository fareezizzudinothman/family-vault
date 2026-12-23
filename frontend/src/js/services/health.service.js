import { request } from '../core/api.js';

/** @returns {Promise<{server: boolean, database?: boolean, storage?: boolean}>} */
export async function getSystemStatus() {
  try {
    const { body } = await request('/health/ready');
    const { database, storage } = body.data.checks;
    return { server: true, database: database === 'up', storage: storage === 'up' };
  } catch {
    return { server: false };
  }
}
