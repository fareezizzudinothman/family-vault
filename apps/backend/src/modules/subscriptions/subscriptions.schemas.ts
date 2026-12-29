import { z } from 'zod';
import {
  date,
  optional,
  pastDate,
  requiredAmount,
  requiredText,
  text,
} from '../../utils/fields.js';
import { linkedIds } from '../records/owned-items.routes.js';

export const subscriptionSchema = z
  .object({
    name: requiredText(100, 'Enter a name.'),
    provider: text(150),
    kind: z.enum([
      'streaming',
      'music',
      'software',
      'storage',
      'news',
      'games',
      'membership',
      'other',
    ]),
    payerId: optional(z.uuid()),
    amount: requiredAmount,
    frequency: z.enum(['monthly', 'quarterly', 'half_yearly', 'yearly']),
    startedOn: optional(pastDate),
    renewsOn: optional(date),
    endsOn: optional(date),
    notes: text(2000),
    documentIds: linkedIds,
  })
  .refine((v) => !v.startedOn || !v.endsOn || v.endsOn >= v.startedOn, {
    path: ['endsOn'],
    message: 'This is before the start.',
  });
export type SubscriptionInput = z.infer<typeof subscriptionSchema>;
