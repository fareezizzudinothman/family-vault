import { call } from '../core/api.js';
import { itemService } from './items.service.js';

export const events = itemService('/calendar/events');
/** Events, birthdays and dates from other pages between two days: { events, dates }. */
export const getCalendar = (from, to) => call(`/calendar?from=${from}&to=${to}`);
