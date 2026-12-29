import { call, post } from '../core/api.js';

const send = (method, path, body) => call(`/members${path}`, { method, ...(body && { body }) });

export const listMembers = async (archived = false) =>
  (await call(`/members${archived ? '?archived=true' : ''}`)).members;
export const getMember = async (id) => (await call(`/members/${id}`)).member;
export const getTree = () => call('/members/tree');
export const createMember = async (member) => (await post('/members', member)).id;
export const updateMember = (id, version, member) => send('PUT', `/${id}`, { ...member, version });
export const updateList = (id, name, version, items) =>
  send('PUT', `/${id}/${name}`, { version, items });
export const archiveMember = (id) => post(`/members/${id}/archive`);
export const restoreMember = (id) => post(`/members/${id}/restore`);
export const setPhoto = (id, file) => call(`/members/${id}/photo`, { method: 'PUT', file });
export const removePhoto = (id) => send('DELETE', `/${id}/photo`);
export const photoUrl = (id) => `/api/members/${id}/photo`;
export const addRelationship = (id, type, relatedId) =>
  post(`/members/${id}/relationships`, { type, relatedId });
export const removeRelationship = (id, relationshipId) =>
  send('DELETE', `/${id}/relationships/${relationshipId}`);
export const addEvent = (id, event) => post(`/members/${id}/events`, event);
export const removeEvent = (id, eventId) => send('DELETE', `/${id}/events/${eventId}`);
