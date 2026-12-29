import { call, post } from '../core/api.js';

const send = (method, path, body) => call(`/vehicles${path}`, { method, ...(body && { body }) });

export const listVehicles = async () => (await call('/vehicles')).vehicles;
export const getVehicle = async (id) => (await call(`/vehicles/${id}`)).vehicle;
export const createVehicle = async (input) => (await post('/vehicles', input)).id;
export const updateVehicle = (id, input) => send('PUT', `/${id}`, input);
export const setVehicleSold = (id, sold) => post(`/vehicles/${id}/${sold ? 'sold' : 'restore'}`);
export const addRecord = (id, kind, input) => post(`/vehicles/${id}/${kind}`, input);
export const updateRecord = (id, kind, recordId, input) =>
  send('PUT', `/${id}/${kind}/${recordId}`, input);
export const deleteRecord = (id, kind, recordId) => send('DELETE', `/${id}/${kind}/${recordId}`);
