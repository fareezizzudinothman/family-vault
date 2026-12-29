import { z } from 'zod';
import {
  date,
  inOrder,
  number,
  optional,
  orderMessage,
  pastDate,
  phone,
  requiredAmount,
  requiredText,
  text,
} from '../../utils/fields.js';
import type { RecordType } from '../../utils/records.js';

export const childSchema = z.object({
  birthTime: optional(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:\d\d)?$/, 'Enter a valid time.')),
  birthPlace: text(150),
  birthWeightKg: optional(number(0.2, 10)),
  birthLengthCm: optional(number(10, 80)),
  birthHeadCm: optional(number(10, 60)),
  birthWeeks: optional(number(20, 45).int('Enter whole weeks.')),
  notes: text(2000),
});
export type ChildInput = z.infer<typeof childSchema>;
export const addSchema = z.object({ memberId: z.uuid('Choose a person.') });
export const versionSchema = z.object({ version: z.number().int().min(1) });

interface ChildRecordType extends RecordType {
  /** Cannot be before the child was born. */
  afterBirth?: readonly string[];
}

/** The kinds of records. Adding one needs an entry here, a table, and one in the page. */
export const RECORD_TYPES = {
  growth: {
    table: 'child_growth',
    owner: 'child_id',
    permission: 'children.view',
    columns: {
      measuredOn: 'measured_on',
      heightCm: 'height_cm',
      weightKg: 'weight_kg',
      headCm: 'head_cm',
      note: 'note',
    },
    numeric: ['heightCm', 'weightKg', 'headCm'],
    order: 'measured_on DESC',
    afterBirth: ['measuredOn'],
    item: z
      .object({
        measuredOn: pastDate,
        heightCm: optional(number(10, 250)),
        weightKg: optional(number(0.2, 300)),
        headCm: optional(number(10, 80)),
        note: text(2000),
      })
      .refine((v) => v.heightCm !== null || v.weightKg !== null || v.headCm !== null, {
        path: ['heightCm'],
        message: 'Enter at least one measurement.',
      }),
  },
  vaccinations: {
    table: 'child_vaccinations',
    owner: 'child_id',
    permission: 'children.medical',
    columns: {
      vaccine: 'vaccine',
      dose: 'dose',
      dueOn: 'due_on',
      givenOn: 'given_on',
      clinic: 'clinic',
      batch: 'batch',
      note: 'note',
    },
    // Still to come first, then the newest.
    order: 'given_on IS NOT NULL, CASE WHEN given_on IS NULL THEN due_on END, given_on DESC',
    afterBirth: ['givenOn', 'dueOn'],
    item: z
      .object({
        vaccine: requiredText(150, 'Enter the vaccine.'),
        dose: text(60),
        dueOn: optional(date),
        givenOn: optional(pastDate),
        clinic: text(150),
        batch: text(60),
        note: text(2000),
      })
      .refine((v) => v.dueOn !== null || v.givenOn !== null, {
        path: ['givenOn'],
        message: 'Enter when it was given or when it is due.',
      }),
  },
  allergies: {
    table: 'child_allergies',
    owner: 'child_id',
    permission: 'children.medical',
    columns: {
      allergen: 'allergen',
      severity: 'severity',
      reaction: 'reaction',
      noticedOn: 'noticed_on',
      note: 'note',
    },
    order: 'lower(allergen)',
    afterBirth: ['noticedOn'],
    item: z.object({
      allergen: requiredText(150, 'Enter what causes it.'),
      severity: optional(z.enum(['mild', 'moderate', 'severe'])),
      reaction: text(500),
      noticedOn: optional(pastDate),
      note: text(2000),
    }),
  },
  medications: {
    table: 'child_medications',
    owner: 'child_id',
    permission: 'children.medical',
    columns: {
      name: 'name',
      dosage: 'dosage',
      prescribedBy: 'prescribed_by',
      startedOn: 'started_on',
      endedOn: 'ended_on',
      note: 'note',
    },
    order: 'ended_on DESC NULLS FIRST, started_on DESC NULLS LAST',
    afterBirth: ['startedOn', 'endedOn'],
    item: z
      .object({
        name: requiredText(150, 'Enter the medicine.'),
        dosage: text(200),
        prescribedBy: text(150),
        startedOn: optional(date),
        endedOn: optional(date),
        note: text(2000),
      })
      .refine(inOrder, orderMessage),
  },
  medicalRecords: {
    table: 'child_medical_records',
    owner: 'child_id',
    permission: 'children.medical',
    columns: {
      kind: 'kind',
      title: 'title',
      happenedOn: 'happened_on',
      place: 'place',
      doctor: 'doctor',
      note: 'note',
    },
    order: 'happened_on DESC',
    afterBirth: ['happenedOn'],
    item: z.object({
      kind: z.enum(['checkup', 'illness', 'hospital', 'test', 'dental', 'other']),
      title: requiredText(150, 'Enter a title.'),
      happenedOn: pastDate,
      place: text(150),
      doctor: text(150),
      note: text(2000),
    }),
  },
  doctors: {
    table: 'child_doctors',
    owner: 'child_id',
    permission: 'children.medical',
    columns: {
      name: 'name',
      specialty: 'specialty',
      clinic: 'clinic',
      phone: 'phone',
      note: 'note',
    },
    order: 'lower(name)',
    item: z.object({
      name: requiredText(150, 'Enter a name.'),
      specialty: text(100),
      clinic: text(150),
      phone: optional(phone),
      note: text(2000),
    }),
  },
  schools: {
    table: 'child_schools',
    owner: 'child_id',
    permission: 'children.view',
    columns: {
      school: 'school',
      level: 'level',
      teacher: 'teacher',
      teacherPhone: 'teacher_phone',
      teacherEmail: 'teacher_email',
      startedOn: 'started_on',
      endedOn: 'ended_on',
      note: 'note',
    },
    order: 'ended_on DESC NULLS FIRST, started_on DESC NULLS LAST',
    afterBirth: ['startedOn', 'endedOn'],
    item: z
      .object({
        school: requiredText(150, 'Enter the school.'),
        level: text(100),
        teacher: text(150),
        teacherPhone: optional(phone),
        teacherEmail: optional(z.email('Enter a valid email address.').max(254)),
        startedOn: optional(date),
        endedOn: optional(date),
        note: text(2000),
      })
      .refine(inOrder, orderMessage),
  },
  fees: {
    table: 'child_school_fees',
    owner: 'child_id',
    permission: 'children.manage',
    columns: {
      description: 'description',
      amount: 'amount',
      dueOn: 'due_on',
      paidOn: 'paid_on',
      note: 'note',
    },
    numeric: ['amount'],
    order: 'paid_on IS NOT NULL, CASE WHEN paid_on IS NULL THEN due_on END, paid_on DESC',
    afterBirth: ['dueOn', 'paidOn'],
    item: z.object({
      description: requiredText(150, 'Enter what it is for.'),
      amount: requiredAmount,
      dueOn: optional(date),
      paidOn: optional(pastDate),
      note: text(2000),
    }),
  },
  milestones: {
    table: 'child_milestones',
    owner: 'child_id',
    permission: 'children.view',
    columns: {
      kind: 'kind',
      title: 'title',
      happenedOn: 'happened_on',
      mediaId: 'media_id',
      note: 'note',
    },
    order: 'happened_on DESC',
    afterBirth: ['happenedOn'],
    item: z.object({
      kind: z.enum([
        'first_words',
        'first_steps',
        'first_tooth',
        'health',
        'learning',
        'social',
        'other',
      ]),
      title: requiredText(150, 'Enter a title.'),
      happenedOn: pastDate,
      mediaId: optional(z.uuid()),
      note: text(2000),
    }),
  },
} as const satisfies Record<string, ChildRecordType>;
export type RecordTypeName = keyof typeof RECORD_TYPES;
export const RECORD_TYPE_NAMES = Object.keys(RECORD_TYPES) as RecordTypeName[];
export const recordType = (name: RecordTypeName): ChildRecordType => RECORD_TYPES[name];
