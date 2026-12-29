import { call } from '../core/api.js';
import { itemService } from './items.service.js';

export const contacts = itemService('/contacts');
/** Agents, workshops, doctors and teachers entered on other pages. */
export const listElsewhere = async () => (await call('/contacts/elsewhere')).contacts;
export const setFavourite = (id, favourite) =>
  call(`/contacts/${id}/favourite`, { method: 'PUT', body: { favourite } });
