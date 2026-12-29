import { call, post } from '../core/api.js';

export const listPeople = () => call('/users');
export const getPerson = async (id) => (await call(`/users/${id}`)).user;
export const updatePerson = async (id, change) =>
  (await call(`/users/${id}`, { method: 'PATCH', body: change })).user;
export const setPermission = async (id, permission, allowed) =>
  (
    await call(`/users/${id}/permissions`, {
      method: 'PUT',
      body: { permissions: { [permission]: allowed } },
    })
  ).user;
export const logOutPerson = (id) => post(`/users/${id}/logout`);
export const sendPasswordReset = (id) => post(`/users/${id}/password-reset`);
export const renameFamily = (name) => call('/family', { method: 'PATCH', body: { name } });

export const listInvitations = async () => (await call('/invitations')).invitations;
export const invite = (email, role) => post('/invitations', { email, role });
export const revokeInvitation = (id) => call(`/invitations/${id}`, { method: 'DELETE' });
export const lookupInvitation = (token) => post('/invitations/lookup', { token });
export const acceptInvitation = (token, displayName, password) =>
  post('/invitations/accept', { token, displayName, password });

export const listActivity = (before) => call(`/audit${before ? `?before=${before}` : ''}`);
