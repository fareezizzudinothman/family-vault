import { call, post } from '../core/api.js';

const send = (method, path, body) => call(`/children${path}`, { method, ...(body && { body }) });

export const listChildren = async (archived = false) =>
  (await call(`/children${archived ? '?archived=true' : ''}`)).children;
export const getChild = async (id) => (await call(`/children/${id}`)).child;
export const addChild = (memberId) => post('/children', { memberId });
export const updateChild = (id, input) => send('PUT', `/${id}`, input);
export const setChildArchived = (id, archived) =>
  post(`/children/${id}/${archived ? 'archive' : 'restore'}`);
export const addRecord = (id, type, input) => post(`/children/${id}/${type}`, input);
export const updateRecord = (id, type, recordId, input) =>
  send('PUT', `/${id}/${type}/${recordId}`, input);
export const deleteRecord = (id, type, recordId) => send('DELETE', `/${id}/${type}/${recordId}`);
