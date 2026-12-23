import { call } from './api.js';

/** Appearance and modules, the same object everywhere. These values apply until it is loaded. */
export const settings = {
  appName: 'Family Vault',
  timezone: undefined,
  dateFormat: 'auto',
  currency: 'MYR',
  theme: 'system',
  modules: { familyTree: true, documents: true, gallery: true, children: true, insurance: true },
  passwordMin: 12,
  logo: null,
};

const SCHEMES = { system: 'light dark', light: 'light', dark: 'dark' };

/** Also called after an administrator changed something. */
export async function loadSettings() {
  Object.assign(settings, await call('/settings/public'));
  document.title = settings.appName;
  document.querySelector('.app-name').textContent = settings.appName;
  document.documentElement.style.colorScheme = SCHEMES[settings.theme];
  // The version makes the browser fetch a changed logo.
  document.querySelector('.app-header img').src = settings.logo
    ? `/api/settings/logo?v=${settings.logo}`
    : '/icons/icon.svg';
}
