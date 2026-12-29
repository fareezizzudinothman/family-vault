import { formatDate, formatMoney } from '../../utils/format.js';
import { amount, link, note, optionalField } from './owned-item.js';

/** Records that homes and things have in common. */

const join = (...parts) => parts.filter(Boolean).join(' · ');
export const phoneLink = (number) => link(`tel:${number.replace(/[^\d+]/g, '')}`, number);

export const VALUATIONS = {
  title: 'Valuations',
  item: 'valuation',
  fields: [
    { name: 'valuedOn', label: 'Date', type: 'date' },
    amount('amount', 'Value', { required: '' }),
    optionalField('source', 'By whom, or how', { maxlength: '150' }),
    note,
  ],
  lines: ({ valuedOn, amount: value, source }) => [
    formatMoney(value),
    join(formatDate(valuedOn), source),
  ],
};

export const MAINTENANCE = {
  title: 'Maintenance',
  item: 'work',
  fields: [
    { name: 'title', label: 'What was done', maxlength: '150' },
    { name: 'doneOn', label: 'Done on', type: 'date' },
    amount('cost', 'Cost'),
    optionalField('contractor', 'By whom', { maxlength: '150' }),
    optionalField('phone', 'Their phone', { type: 'tel' }),
    note,
  ],
  lines: ({ title, doneOn, cost, contractor, phone }) => [
    title,
    join(formatDate(doneOn), cost !== null && formatMoney(cost), contractor),
    phone && phoneLink(phone),
  ],
};
