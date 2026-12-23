import { z } from 'zod';

export const CATEGORIES = [
  'everyday',
  'celebration',
  'holiday',
  'school',
  'sports',
  'other',
] as const;

const tag = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'A tag cannot be empty.')
  .max(40, 'Use at most 40 characters per tag.');
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .transform((value) => value || null)
    .nullable()
    .default(null);
const ids = (max: number) =>
  z
    .array(z.uuid())
    .max(max)
    .transform((list) => [...new Set(list)]);
const visibility = z.enum(['family', 'private']);
const version = z.number().int().min(1);

/** A clock time without a time zone, as in `2024-05-01T18:30` or with seconds. */
export const clockTime = z
  .string('Enter a date and time.')
  .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/, 'Enter a date and time.')
  .refine(
    (value) => value >= '1800' && !Number.isNaN(Date.parse(`${value}Z`)),
    'Enter a valid date and time.',
  );

export const mediaSchema = z.object({
  version,
  caption: text(200),
  description: text(2000),
  category: z.preprocess((v) => (v === '' ? null : v), z.enum(CATEGORIES).nullable().default(null)),
  takenAt: clockTime,
  visibility,
  tags: z
    .array(tag)
    .max(20, 'Use at most 20 tags.')
    .default([])
    .transform((tags) => [...new Set(tags)].sort()),
  memberIds: ids(50).default([]),
});
export type MediaInput = Omit<z.infer<typeof mediaSchema>, 'version'>;

export const uploadSchema = z.object({
  album: z.uuid().optional(),
  visibility: visibility.default('family'),
  /** Used when the file itself does not say when it was taken. */
  date: clockTime.optional(),
});
export type UploadOptions = z.infer<typeof uploadSchema>;

export const listSchema = z.object({
  search: z.string().trim().max(100).default(''),
  kind: z.enum(['photo', 'video']).optional(),
  category: z.enum(CATEGORIES).optional(),
  tag: tag.optional(),
  member: z.uuid().optional(),
  album: z.uuid().optional(),
  favourite: z.stringbool().default(false),
  trashed: z.stringbool().default(false),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});
export type MediaFilter = z.infer<typeof listSchema>;

export const albumSchema = z.object({
  title: z
    .string('Enter a title.')
    .trim()
    .min(1, 'Enter a title.')
    .max(100, 'Use at most 100 characters.'),
  description: text(2000),
  visibility: visibility.default('family'),
});
export type AlbumInput = z.infer<typeof albumSchema>;
export const albumUpdateSchema = albumSchema.extend({ version });
export const albumMediaSchema = z.object({ mediaIds: ids(500) });
export const downloadSchema = z.object({ download: z.stringbool().default(false) });
