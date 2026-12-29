import { call } from './api.js';
import { applyTheme } from './theme.js';

/** Appearance and modules, the same object everywhere. These values apply until it is loaded. */
export const settings = {
  appName: 'Family Vault',
  timezone: undefined,
  dateFormat: 'auto',
  currency: 'MYR',
  theme: 'system',
  modules: {
    familyTree: true,
    documents: true,
    gallery: true,
    children: true,
    insurance: true,
    vehicles: true,
    property: true,
    inventory: true,
    finances: true,
    contacts: true,
    emergency: true,
    calendar: true,
    reminders: true,
    notes: true,
    subscriptions: true,
  },
  passwordMin: 12,
  logo: null,
};

/** Also called after an administrator changed something. */
export async function loadSettings() {
  Object.assign(settings, await call('/settings/public'));
  document.title = settings.appName;
  document.querySelector('.app-name').textContent = settings.appName;
  applyTheme(settings.theme);
  // The version makes the browser fetch a changed logo.
  document.querySelector('.app-header img').src = settings.logo
    ? `/api/settings/logo?v=${settings.logo}`
    : '/icons/icon.svg';
}
