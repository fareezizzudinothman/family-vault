import { call } from '../core/api.js';
import { itemService } from './items.service.js';

/** `get()` is logged on the server: open a profile only when someone asks for it. */
export const emergency = itemService('/emergency');
/** Everyone, with or without a profile. */
export const listEmergencyPeople = async () => (await call('/emergency')).people;
