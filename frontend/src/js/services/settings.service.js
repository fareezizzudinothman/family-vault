import { call, post } from '../core/api.js';

export const getSettings = () => call('/settings');
export const saveSettings = (version, settings) =>
  call('/settings', { method: 'PUT', body: { version, settings } });
export const setLogo = (file) => call('/settings/logo', { method: 'PUT', file });
export const removeLogo = () => call('/settings/logo', { method: 'DELETE' });
export const getSystem = () => call('/settings/system');
export const checkFolder = (path) => post('/settings/storage/check', { path });
export const moveStorage = (path) => post('/settings/storage/move', { path });
export const getMove = async () => (await call('/settings/storage/move')).move;
export const getDashboard = () => call('/dashboard');
