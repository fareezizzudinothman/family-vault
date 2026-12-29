import { call } from '../core/api.js';
import { itemService } from './items.service.js';

/** What the family owns, owes and pays every month, from all modules. */
export const getFinances = () => call('/finances');
export const savings = itemService('/finances/savings');
export const loans = itemService('/finances/loans');
export const commitments = itemService('/finances/commitments');
