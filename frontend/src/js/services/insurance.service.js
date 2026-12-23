import { call, post } from '../core/api.js';

const send = (method, path, body) => call(`/insurance${path}`, { method, ...(body && { body }) });

/** { policies, totals } */
export const getOverview = () => call('/insurance');
export const getPolicy = async (id) => (await call(`/insurance/${id}`)).policy;
export const createPolicy = async (input) => (await post('/insurance', input)).id;
export const updatePolicy = (id, input) => send('PUT', `/${id}`, input);
export const setPolicyEnded = (id, ended) => post(`/insurance/${id}/${ended ? 'end' : 'restore'}`);
export const addRecord = (id, kind, input) => post(`/insurance/${id}/${kind}`, input);
export const updateRecord = (id, kind, recordId, input) =>
  send('PUT', `/${id}/${kind}/${recordId}`, input);
export const deleteRecord = (id, kind, recordId) => send('DELETE', `/${id}/${kind}/${recordId}`);
