import { call, post } from '../core/api.js';

export const getSessionUser = async () => (await call('/auth/session')).user;
export const login = (email, password) => post('/auth/login', { email, password });
export const loginWithCode = (code) => post('/auth/login/mfa', { code });
export const logout = () => post('/auth/logout');
export const requestReset = (email) => post('/auth/password/forgot', { email });
export const resetPassword = (token, password) => post('/auth/password/reset', { token, password });
export const changePassword = (currentPassword, newPassword) =>
  post('/auth/password/change', { currentPassword, newPassword });
export const startMfaSetup = (password) => post('/auth/mfa/setup', { password });
export const confirmMfaSetup = (code) => post('/auth/mfa/confirm', { code });
export const disableMfa = (password) => post('/auth/mfa/disable', { password });
export const listSessions = async () => (await call('/auth/sessions')).sessions;
export const endSession = (id) => call(`/auth/sessions/${id}`, { method: 'DELETE' });
