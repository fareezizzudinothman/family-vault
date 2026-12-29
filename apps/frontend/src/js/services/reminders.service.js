import { call, post } from '../core/api.js';

/** Tells the bell at the top that its number has changed. */
const changed = () => window.dispatchEvent(new Event('reminders-changed'));

export const getReminders = () => call('/reminders');
export async function hideReminders(items) {
  await post('/reminders/hide', { items });
  changed();
}
export async function showAllReminders() {
  await post('/reminders/show-all');
  changed();
}
export async function saveReminderSettings(settings) {
  await call('/reminders/settings', { method: 'PUT', body: settings });
  changed();
}
