import { request } from '../core/api.js';

/** @returns {Promise<{server: string, database?: string, storage?: string}>} states as sent by the API */
export async function getSystemStatus() {
  try {
    const { body } = await request('/health/ready');
    return { server: 'up', ...body.data.checks };
  } catch {
    return { server: 'down' };
  }
}
