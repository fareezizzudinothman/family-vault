import { z } from 'zod';
import type { StorageDirectory } from '../../services/storage/local-storage.service.js';

interface Category {
  directory: StorageDirectory;
  /** Shared documents in this category also need the documents.sensitive permission. */
  sensitive: boolean;
}
const category = (directory: StorageDirectory, sensitive = false): Category => ({
  directory,
  sensitive,
});

export const CATEGORIES = {
  identity: category('documents/personal', true),
  personal: category('documents/personal'),
  family: category('documents/family'),
  education: category('documents/personal'),
  medical: category('documents/medical', true),
  financial: category('documents/financial', true),
  legal: category('documents/legal', true),
  property: category('documents/properties'),
  insurance: category('documents/insurance'),
  vehicle: category('documents/vehicles'),
};
export type CategoryName = keyof typeof CATEGORIES;
export const CATEGORY_NAMES = Object.keys(CATEGORIES) as [CategoryName, ...CategoryName[]];
export const SENSITIVE_CATEGORIES = CATEGORY_NAMES.filter((name) => CATEGORIES[name].sensitive);

const date = z.iso
  .date('Enter a valid date.')
  .refine((v) => v >= '1800-01-01', 'Enter a valid date.');
const optionalDate = z.preprocess((v) => (v === '' ? null : v), date.nullable().default(null));
const tag = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'A tag cannot be empty.')
  .max(40, 'Use at most 40 characters per tag.');

const details = z.object({
  title: z
    .string('Enter a title.')
    .trim()
    .min(1, 'Enter a title.')
    .max(200, 'Use at most 200 characters.'),
  category: z.enum(CATEGORY_NAMES, 'Choose a category.'),
  description: z
    .string()
    .trim()
    .max(2000, 'Use at most 2000 characters.')
    .transform((value) => value || null)
    .nullable()
    .default(null),
  issuedOn: optionalDate,
  expiresOn: optionalDate,
  visibility: z.enum(['family', 'private']).default('family'),
  tags: z
    .array(tag)
    .max(20, 'Use at most 20 tags.')
    .default([])
    .transform((tags) => [...new Set(tags)].sort()),
  memberIds: z
    .array(z.uuid())
    .max(50)
    .default([])
    .transform((ids) => [...new Set(ids)]),
});
const datesInOrder = (d: { issuedOn: string | null; expiresOn: string | null }) =>
  !d.issuedOn || !d.expiresOn || d.expiresOn >= d.issuedOn;
const datesMessage = { path: ['expiresOn'], message: 'This is before the issue date.' };

export const detailsSchema = details.refine(datesInOrder, datesMessage);
export type DocumentDetails = z.infer<typeof detailsSchema>;

export const newVersionSchema = z.object({
  uploadId: z.uuid(),
  allowDuplicate: z.boolean().default(false),
});
export const createSchema = details
  .extend(newVersionSchema.shape)
  .refine(datesInOrder, datesMessage);
export const updateSchema = details
  .extend({ version: z.number().int().min(1) })
  .refine(datesInOrder, datesMessage);

export const listSchema = z.object({
  search: z.string().trim().max(100).default(''),
  category: z.enum(CATEGORY_NAMES).optional(),
  tag: tag.optional(),
  member: z.uuid().optional(),
  /** Only documents that expire within this many days, including expired ones. */
  expiring: z.coerce.number().int().min(0).max(3650).optional(),
  trashed: z.stringbool().default(false),
  sort: z.enum(['newest', 'title', 'expiry']).default('newest'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type ListFilter = z.infer<typeof listSchema>;

export const contentSchema = z.object({
  number: z.coerce.number().int().min(1).optional(),
  download: z.stringbool().default(false),
});
