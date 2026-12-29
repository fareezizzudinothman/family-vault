import { call, post } from '../core/api.js';

/** Properties and assets have the same routes. */
const service = (base) => ({
  list: async () => (await call(base)).items,
  get: async (id) => (await call(`${base}/${id}`)).item,
  create: async (input) => (await post(base, input)).id,
  update: (id, input) => call(`${base}/${id}`, { method: 'PUT', body: input }),
  setPhotos: (id, mediaIds) => call(`${base}/${id}/photos`, { method: 'PUT', body: { mediaIds } }),
  setArchived: (id, archived) => post(`${base}/${id}/${archived ? 'archive' : 'restore'}`),
  addRecord: (id, kind, input) => post(`${base}/${id}/${kind}`, input),
  updateRecord: (id, kind, recordId, input) =>
    call(`${base}/${id}/${kind}/${recordId}`, { method: 'PUT', body: input }),
  deleteRecord: (id, kind, recordId) =>
    call(`${base}/${id}/${kind}/${recordId}`, { method: 'DELETE' }),
});

export const properties = service('/properties');
export const assets = service('/assets');
