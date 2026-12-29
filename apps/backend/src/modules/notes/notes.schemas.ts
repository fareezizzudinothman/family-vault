import { z } from 'zod';
import { requiredText, text } from '../../utils/fields.js';
import { linkedIds } from '../records/owned-items.routes.js';

export const noteSchema = z.object({
  name: requiredText(150, 'Enter a title.'),
  body: text(20_000),
  category: z.enum([
    'general',
    'household',
    'shopping',
    'school',
    'travel',
    'recipe',
    'idea',
    'other',
  ]),
  visibility: z.enum(['family', 'private']),
  tags: z
    .array(z.string().trim().toLowerCase().min(1).max(40, 'Use at most 40 characters for a tag.'))
    .max(20, 'Use at most 20 tags.')
    .default([])
    .transform((tags) => [...new Set(tags)].sort()),
  memberIds: linkedIds,
  documentIds: linkedIds,
});
export type NoteInput = z.infer<typeof noteSchema>;

export const pinSchema = z.object({ pinned: z.boolean() });
export const favouriteSchema = z.object({ favourite: z.boolean() });
