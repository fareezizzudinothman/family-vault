import { call } from '../core/api.js';

export const getSettings = () => call('/settings');
export const saveSettings = (version, settings) =>
  call('/settings', { method: 'PUT', body: { version, settings } });
export const setLogo = (file) => call('/settings/logo', { method: 'PUT', file });
export const removeLogo = () => call('/settings/logo', { method: 'DELETE' });
export const getSystem = () => call('/settings/system');
export const getDashboard = () => call('/dashboard');
