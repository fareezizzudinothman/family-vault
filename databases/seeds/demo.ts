/**
 * Made-up data to try the app with. Local development only.
 *
 *   npm run demo:add      creates the demo family and prints its login
 *   npm run demo:remove   deletes that family completely, and nothing else
 *
 * Everything is added through the running app, so it follows the same rules as real use.
 */
import { randomInt } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import type pg from 'pg';
import { createAccount } from '../../apps/backend/src/modules/auth/account-admin.js';
import { todayIn } from '../../apps/backend/src/modules/settings/settings.service.js';
import { loadDatabaseConfig } from '../connection/database.config.js';
import { createDatabasePool, withTransaction } from '../connection/database.pool.js';
import { findMissingPatches } from '../connection/required-patches.js';
import { drawFace, drawPdf, drawScene, type Face } from './demo-pictures.js';

const EMAIL = 'demo@example.com';
const APP = (process.env.APP_URL ?? 'http://localhost:3100').replace(/\/$/, '');
const day = (offset: number) => todayIn('Asia/Kuala_Lumpur', offset);
/** The same day as `offset` days from now, but `years` ago. */
const yearsAgo = (years: number, offset: number) => {
  const [year, ...rest] = day(offset).split('-');
  return [Number(year) - years, ...rest].join('-').replace('-02-29', '-02-28');
};

const isLocal = (host: string | undefined) =>
  ['127.0.0.1', 'localhost', '::1'].includes(host ?? '');
if (!isLocal(process.env.DB_HOST) || !isLocal(new URL(APP).hostname)) {
  throw new Error('Demo data is only for a local database and a local app.');
}

let cookie = '';
async function call<T = { id: string }>(
  method: string,
  address: string,
  body?: object,
  headers: Record<string, string> = {},
): Promise<T> {
  const isFile = Buffer.isBuffer(body);
  const response = await fetch(`${APP}/api${address}`, {
    method,
    headers: {
      Origin: APP,
      Cookie: cookie,
      ...(body && !isFile && { 'Content-Type': 'application/json' }),
      ...headers,
    },
    ...(body && { body: isFile ? new Uint8Array(body) : JSON.stringify(body) }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${address}: ${response.status} ${text}`);
  cookie = response.headers.getSetCookie()[0]?.split(';')[0] ?? cookie;
  return text ? (JSON.parse(text) as { data: T }).data : (undefined as T);
}
const upload = <T>(address: string, name: string, data: Buffer) =>
  call<T>('POST', address, data, {
    'Content-Type': 'application/octet-stream',
    'X-File-Name': encodeURIComponent(name),
  });

async function add(pool: pg.Pool): Promise<void> {
  const missing = await findMissingPatches(pool);
  if (missing.length) throw new Error(`Apply these patches first: ${missing.join(', ')}`);
  // Random, because a password written in the code would be known to everyone who reads it.
  const word = () =>
    ['mango', 'river', 'kite', 'lamp', 'cloud', 'tiger', 'pearl', 'comet'][randomInt(8)]!;
  const password = `${word()}-${word()}-${randomInt(100_000, 1_000_000)}`;
  await createAccount(pool, {
    email: EMAIL,
    displayName: 'Aisyah',
    familyName: 'Keluarga Demo',
    password,
  });
  // Printed first, so the login is known even if a later step fails.
  process.stdout.write(`Demo login: ${EMAIL}  ${password}\n`);
  await call('POST', '/auth/login', { email: EMAIL, password });

  // People
  const person = async (input: Record<string, unknown>, face?: Face) => {
    const { id } = await call('POST', '/members', input);
    if (face) {
      await call('PUT', `/members/${id}/photo`, await drawFace(face), {
        'Content-Type': 'image/jpeg',
      });
    }
    return id;
  };
  const grandfather = await person(
    {
      fullName: 'Hassan bin Omar',
      nickname: 'Tok Wan',
      gender: 'male',
      dateOfBirth: yearsAgo(71, 25),
      birthplace: 'Alor Setar',
      occupation: 'Retired teacher',
      bloodGroup: 'O+',
    },
    { light: '#c9d2c4', hair: 'short' },
  );
  const grandmother = await person(
    {
      fullName: 'Zainab binti Yusof',
      nickname: 'Tok Mak',
      gender: 'female',
      dateOfBirth: yearsAgo(68, 140),
      birthplace: 'Kota Bharu',
    },
    { light: '#dccdc6', hair: 'scarf' },
  );
  const father = await person(
    {
      fullName: 'Faizal bin Hassan',
      nickname: 'Abah',
      gender: 'male',
      dateOfBirth: yearsAgo(39, 200),
      birthplace: 'Kuala Lumpur',
      occupation: 'Civil engineer',
      bloodGroup: 'A+',
      email: 'faizal@example.com',
    },
    { light: '#bccbd6', hair: 'short' },
  );
  const mother = await person(
    {
      fullName: 'Aisyah binti Rahman',
      nickname: 'Ibu',
      gender: 'female',
      dateOfBirth: yearsAgo(37, 9),
      birthplace: 'Ipoh',
      occupation: 'Pharmacist',
      bloodGroup: 'B+',
      email: 'aisyah@example.com',
    },
    { light: '#cfd9d2', hair: 'scarf' },
  );
  const son = await person(
    {
      fullName: 'Adam bin Faizal',
      nickname: 'Along',
      gender: 'male',
      dateOfBirth: yearsAgo(8, 41),
      birthplace: 'Kuala Lumpur',
    },
    { light: '#dfd2b8', hair: 'short' },
  );
  const daughter = await person(
    {
      fullName: 'Hana binti Faizal',
      nickname: 'Adik',
      gender: 'female',
      dateOfBirth: yearsAgo(2, 0),
      birthplace: 'Shah Alam',
    },
    { light: '#dcc7bd', hair: 'long' },
  );
  await person({
    fullName: 'Farah binti Hassan',
    nickname: 'Mak Su',
    gender: 'female',
    dateOfBirth: yearsAgo(33, 55),
    occupation: 'Graphic designer',
  });
  const relate = (id: string, type: string, relatedId: string) =>
    call('POST', `/members/${id}/relationships`, { type, relatedId });
  await relate(grandfather, 'spouse', grandmother);
  await relate(father, 'spouse', mother);
  for (const parent of [grandfather, grandmother]) await relate(father, 'parent', parent);
  for (const child of [son, daughter]) {
    await relate(child, 'parent', father);
    await relate(child, 'parent', mother);
  }
  const aunt = (
    await call<{ members: { id: string; nickname: string }[] }>('GET', '/members')
  ).members.find(({ nickname }) => nickname === 'Mak Su')!.id;
  await relate(aunt, 'parent', grandfather);
  await relate(aunt, 'parent', grandmother);

  const version = async (id: string) =>
    (await call<{ member: { version: number } }>('GET', `/members/${id}`)).member.version;
  const setList = async (id: string, name: string, items: object[]) =>
    call('PUT', `/members/${id}/${name}`, { version: await version(id), items });
  await setList(mother, 'phones', [{ label: 'Mobile', number: '+60 10-000 0001' }]);
  await setList(father, 'phones', [{ label: 'Mobile', number: '+60 10-000 0002' }]);
  await setList(mother, 'addresses', [
    {
      label: 'Home',
      street: '1 Jalan Contoh',
      postcode: '40000',
      city: 'Shah Alam',
      state: 'Selangor',
      country: 'Malaysia',
    },
  ]);
  await setList(mother, 'identifications', [
    { type: 'passport', number: 'DEMO-0001', country: 'Malaysia', expiresOn: day(48) },
  ]);
  await setList(father, 'identifications', [
    { type: 'driving_licence', number: 'DEMO-0002', country: 'Malaysia', expiresOn: day(-6) },
  ]);

  // Documents
  const document = async (
    title: string,
    input: Record<string, unknown>,
    lines: string[] = [],
  ): Promise<string> => {
    const file = drawPdf(title, ['SAMPLE - not a real document', ...lines]);
    const { upload: received } = await upload<{ upload: { id: string } }>(
      '/documents/uploads',
      `${title}.pdf`,
      file,
    );
    return (await call('POST', '/documents', { title, uploadId: received.id, ...input })).id;
  };
  await document('Marriage certificate', {
    category: 'family',
    memberIds: [father, mother],
    tags: ['original in safe'],
  });
  await document('Birth certificate Hana', { category: 'identity', memberIds: [daughter] });
  await document('House loan agreement', { category: 'financial', tags: ['house'] });
  await document('School report Adam', {
    category: 'education',
    memberIds: [son],
    tags: ['school'],
  });
  await document('Road tax', { category: 'vehicle', expiresOn: day(19), memberIds: [father] });
  const medicalCard = await document('Medical card booklet', {
    category: 'insurance',
    memberIds: [mother],
  });
  const lifePolicy = await document('Life policy schedule', {
    category: 'insurance',
    memberIds: [father],
  });

  // Photos
  const photo = async (scene: string, taken: string, input: Record<string, unknown>) => {
    const { id } = await upload<{ id: string }>(
      `/gallery?date=${taken}`,
      `${scene}.jpg`,
      await drawScene(scene),
    );
    await call('PUT', `/gallery/${id}`, {
      version: 1,
      takenAt: taken,
      visibility: 'family',
      ...input,
    });
    return id;
  };
  const at = (offset: number, time = '10:30:00') => `${day(offset)}T${time}`;
  const holiday = [
    await photo('beach', at(-34), {
      caption: 'Morning at the beach',
      category: 'holiday',
      tags: ['beach', 'langkawi'],
      memberIds: [son, daughter],
    }),
    await photo('sunset', at(-34, '19:10:00'), {
      caption: 'Sunset from the balcony',
      category: 'holiday',
      tags: ['langkawi'],
    }),
    await photo('hills', at(-32), {
      caption: 'Cable car view',
      category: 'holiday',
      tags: ['langkawi'],
      memberIds: [father, mother],
    }),
  ];
  const lights = await photo('lanterns', at(-250, '20:15:00'), {
    caption: 'Raya lanterns',
    category: 'celebration',
    tags: ['raya'],
  });
  await photo('cake', yearsAgo(1, 41) + 'T16:00:00', {
    caption: 'Adam turns seven',
    category: 'celebration',
    tags: ['birthday'],
    memberIds: [son],
  });
  const kite = await photo('kite', at(-12, '17:20:00'), {
    caption: 'Kite day with Tok Wan',
    category: 'everyday',
    memberIds: [son, grandfather],
  });
  const cityPhoto = await photo('city', at(-5, '20:40:00'), {
    caption: 'Dinner in the city',
    category: 'everyday',
    memberIds: [father, mother],
  });
  const gardenPhoto = await photo('garden', at(-2), {
    caption: "Tok Mak's garden",
    category: 'everyday',
    memberIds: [grandmother, daughter],
  });
  for (const id of [holiday[0]!, kite]) await call('PUT', `/gallery/${id}/favourite`);
  const album = async (title: string, description: string, mediaIds: string[]) => {
    const { id } = await call('POST', '/gallery/albums', { title, description });
    await call('POST', `/gallery/albums/${id}/media`, { mediaIds });
  };
  await album('Langkawi', 'Four days by the sea.', holiday);
  await album('Raya', 'Lanterns, food and family.', [lights]);

  // Children
  const record = (id: string, kind: string, input: object) =>
    call('POST', `/children/${id}/${kind}`, input);
  for (const id of [son, daughter]) await call('POST', '/children', { memberId: id });
  await call('PUT', `/children/${daughter}`, {
    version: 1,
    birthTime: '06:42',
    birthPlace: 'Demo Hospital, Shah Alam',
    birthWeightKg: 3.1,
    birthLengthCm: 49,
    birthHeadCm: 34,
    birthWeeks: 39,
  });
  await call('PUT', `/children/${son}`, {
    version: 1,
    birthWeightKg: 3.4,
    birthLengthCm: 51,
    birthWeeks: 40,
  });
  for (const [days, heightCm, weightKg, headCm] of [
    [670, 57, 5.1, 38.5],
    [610, 62, 6.4, 40.8],
    [520, 68, 7.9, 43.2],
    [400, 74, 9.0, 45],
    [280, 79.5, 10.1, 46.3],
    [150, 83, 11, 47.1],
    [20, 86.5, 11.9, 47.8],
  ] as const) {
    await record(daughter, 'growth', { measuredOn: day(-days), heightCm, weightKg, headCm });
  }
  for (const [years, heightCm, weightKg] of [
    [6, 87, 12.1],
    [5, 95, 14],
    [4, 103, 16.2],
    [3, 109, 18.5],
    [2, 115.5, 20.6],
    [1, 121, 23.1],
    [0, 126.5, 25.4],
  ] as const) {
    await record(son, 'growth', { measuredOn: yearsAgo(years, -40), heightCm, weightKg });
  }
  for (const [kind, title, days, more] of [
    ['first_tooth', 'First tooth', 540, {}],
    ['first_words', 'Said "kucing"', 390, { note: "Pointing at the neighbour's cat." }],
    ['first_steps', 'Three steps to Tok Mak', 340, {}],
    ['social', 'First beach trip', 34, { mediaId: holiday[0] }],
  ] as const) {
    await record(daughter, 'milestones', { kind, title, happenedOn: day(-days), ...more });
  }
  await record(son, 'milestones', {
    kind: 'learning',
    title: 'Flew a kite without help',
    happenedOn: day(-12),
    mediaId: kite,
  });
  await record(daughter, 'vaccinations', {
    vaccine: 'MMR',
    dose: '1st dose',
    givenOn: day(-450),
    clinic: 'Klinik Contoh',
  });
  await record(daughter, 'vaccinations', {
    vaccine: 'Sample booster',
    dose: '2nd dose',
    dueOn: day(12),
    clinic: 'Klinik Contoh',
  });
  await record(son, 'allergies', {
    allergen: 'Peanuts',
    severity: 'severe',
    reaction: 'Swelling and hives',
  });
  await record(son, 'doctors', {
    name: 'Dr Demo',
    specialty: 'Paediatrics',
    clinic: 'Klinik Contoh',
    phone: '+60 3-0000 0000',
  });
  await record(son, 'medicalRecords', {
    kind: 'dental',
    title: 'Dental check',
    happenedOn: day(-75),
    place: 'Klinik Gigi Contoh',
  });
  await record(son, 'schools', {
    school: 'SK Contoh',
    level: 'Year 2',
    teacher: 'Cikgu Demo',
    teacherEmail: 'cikgu@example.com',
    startedOn: yearsAgo(1, -340),
  });
  await record(son, 'fees', { description: 'Next school year', amount: 420, dueOn: day(16) });
  await record(son, 'fees', {
    description: 'School trip',
    amount: 85,
    dueOn: day(-40),
    paidOn: day(-44),
  });

  // Insurance
  const policy = async (input: Record<string, unknown>, payments: number[] = []) => {
    const { id } = await call('POST', '/insurance', input);
    for (const days of payments) {
      await call('POST', `/insurance/${id}/payments`, {
        paidOn: day(-days),
        amount: input.premiumAmount,
      });
    }
    return id;
  };
  const agent = {
    agentName: 'Agent Demo',
    agentPhone: '+60 10-000 0009',
    agentEmail: 'agent@example.com',
  };
  await policy(
    {
      category: 'life',
      provider: 'Contoh Life',
      plan: 'Family Protect',
      policyNumber: 'DEMO-L-100',
      holderId: father,
      insuredIds: [father],
      coverageAmount: 500_000,
      premiumAmount: 280,
      frequency: 'monthly',
      startsOn: yearsAgo(6, 0),
      documentIds: [lifePolicy],
      ...agent,
    },
    [8, 38, 69],
  );
  const medical = await policy(
    {
      category: 'medical',
      provider: 'Contoh Health',
      plan: 'Medical Card Plus',
      policyNumber: 'DEMO-M-200',
      holderId: mother,
      insuredIds: [father, mother, son, daughter],
      coverageAmount: 150_000,
      premiumAmount: 390,
      frequency: 'monthly',
      startsOn: yearsAgo(4, 27),
      renewsOn: day(27),
      documentIds: [medicalCard],
      ...agent,
    },
    [5, 35],
  );
  await policy(
    {
      category: 'education',
      provider: 'Contoh Life',
      plan: 'Future Scholar',
      policyNumber: 'DEMO-E-300',
      holderId: mother,
      insuredIds: [son],
      coverageAmount: 80_000,
      premiumAmount: 600,
      frequency: 'quarterly',
      startsOn: yearsAgo(3, 0),
    },
    [60],
  );
  const homePolicy = await policy({
    category: 'home',
    provider: 'Rumah General',
    plan: 'House owner',
    policyNumber: 'DEMO-H-400',
    holderId: father,
    coverageAmount: 350_000,
    premiumAmount: 410,
    frequency: 'yearly',
    expiresOn: day(74),
  });
  const carPolicy = await policy({
    category: 'vehicle',
    provider: 'Rumah General',
    plan: 'Car comprehensive',
    policyNumber: 'DEMO-V-500',
    holderId: father,
    coverageAmount: 62_000,
    premiumAmount: 1450,
    frequency: 'yearly',
    expiresOn: day(19),
  });
  await call('POST', `/insurance/${medical}/claims`, {
    title: 'Hospital stay, two nights',
    status: 'paid',
    claimedOn: day(-160),
    amount: 4200,
    paidAmount: 3950,
    reference: 'DEMO-C-1',
  });
  await call('POST', `/insurance/${medical}/claims`, {
    title: 'Specialist visit',
    status: 'submitted',
    claimedOn: day(-9),
    amount: 380,
    reference: 'DEMO-C-2',
  });
  // Vehicles
  const vehicle = async (
    input: Record<string, unknown>,
    history: Record<string, Record<string, unknown>[]>,
  ) => {
    const { id } = await call('POST', '/vehicles', input);
    for (const [kind, list] of Object.entries(history)) {
      for (const item of list) await call('POST', `/vehicles/${id}/${kind}`, item);
    }
  };
  const workshop = { name: 'Bengkel Contoh', phone: '+60 3-0000 0011', address: 'Shah Alam' };
  await vehicle(
    {
      registrationNumber: 'DEMO 1',
      type: 'car',
      brand: 'Perodua',
      model: 'Alza',
      year: 2022,
      colour: 'Grey',
      chassisNumber: 'DEMO-CHASSIS-1',
      engineNumber: 'DEMO-ENGINE-1',
      ownerId: father,
      policyId: carPolicy,
      purchasedOn: yearsAgo(3, 19),
      purchasePrice: 68_000,
      mileage: 48_000,
      loanLender: 'Bank Contoh',
      loanReference: 'DEMO-HP-1',
      loanAmount: 60_000,
      loanMonthly: 760,
      loanStartsOn: yearsAgo(3, 19),
      loanEndsOn: yearsAgo(-4, 19),
    },
    {
      tax: [
        { expiresOn: day(19), paidOn: day(-346), amount: 90 },
        { expiresOn: day(-346), paidOn: day(-711), amount: 90 },
      ],
      maintenance: [
        {
          kind: 'service',
          title: '50,000 km service',
          doneOn: day(-38),
          mileage: 50_120,
          cost: 385,
          workshop: workshop.name,
          nextOn: day(142),
          nextMileage: 60_000,
        },
        {
          kind: 'tyres',
          title: 'Four new tyres',
          doneOn: day(-120),
          mileage: 47_300,
          cost: 1180,
          workshop: 'Tayar Contoh',
        },
        {
          kind: 'repair',
          title: 'Front brake pads',
          doneOn: day(-121),
          mileage: 47_290,
          cost: 260,
          workshop: workshop.name,
        },
        {
          kind: 'service',
          title: '40,000 km service',
          doneOn: day(-225),
          mileage: 40_050,
          cost: 420,
          workshop: workshop.name,
        },
      ],
      workshops: [workshop],
    },
  );
  await vehicle(
    {
      registrationNumber: 'DEMO 2',
      type: 'car',
      brand: 'Toyota',
      model: 'Vios',
      year: 2018,
      colour: 'White',
      ownerId: mother,
      currentValue: 48_000,
      mileage: 86_400,
      nextServiceMileage: 86_000,
    },
    { tax: [{ expiresOn: day(158), paidOn: day(-207), amount: 90 }] },
  );
  await vehicle(
    {
      registrationNumber: 'DEMO 3',
      type: 'motorcycle',
      brand: 'Yamaha',
      model: 'LC135',
      year: 2015,
      ownerId: grandfather,
      nextServiceOn: day(64),
    },
    { tax: [{ expiresOn: day(-6), paidOn: day(-371), amount: 2 }] },
  );
  // Property and inventory
  const owned = async (
    base:
      | 'properties'
      | 'assets'
      | 'finances/savings'
      | 'finances/loans'
      | 'finances/commitments'
      | 'contacts'
      | 'emergency'
      | 'calendar/events'
      | 'notes'
      | 'subscriptions',
    input: Record<string, unknown>,
    records: Record<string, Record<string, unknown>[]> = {},
    mediaIds: string[] = [],
  ): Promise<string> => {
    const { id } = await call('POST', `/${base}`, input);
    for (const [kind, list] of Object.entries(records)) {
      for (const item of list) await call('POST', `/${base}/${id}/${kind}`, item);
    }
    if (mediaIds.length) await call('PUT', `/${base}/${id}/photos`, { mediaIds });
    return id;
  };
  const house = await owned(
    'properties',
    {
      name: 'Shah Alam house',
      type: 'house',
      usage: 'home',
      address: '12 Jalan Contoh, 40000 Shah Alam',
      size: '1,650 sq ft',
      titleNumber: 'DEMO-GERAN-12',
      tenure: 'freehold',
      owners: [
        { memberId: father, share: 60 },
        { memberId: mother, share: 40 },
      ],
      policyId: homePolicy,
      purchasedOn: yearsAgo(8, 60),
      purchasePrice: 520_000,
      loanLender: 'Bank Contoh',
      loanReference: 'DEMO-HL-1',
      loanAmount: 468_000,
      loanMonthly: 2_150,
      loanStartsOn: yearsAgo(8, 60),
      loanEndsOn: yearsAgo(-22, 60),
    },
    {
      valuations: [
        { valuedOn: day(-90), amount: 690_000, source: 'Bank valuation' },
        { valuedOn: yearsAgo(3, 0), amount: 610_000, source: 'Property agent' },
      ],
      maintenance: [
        {
          title: 'Air conditioners cleaned',
          doneOn: day(-25),
          cost: 320,
          contractor: 'Sejuk Contoh',
          phone: '+60 3-0000 0012',
        },
        { title: 'Roof leak repaired', doneOn: day(-140), cost: 1_450, contractor: 'Bina Contoh' },
      ],
      utilities: [
        {
          kind: 'electricity',
          provider: 'Tenaga Contoh',
          accountNumber: 'DEMO-E-1',
          amount: 260,
          frequency: 'monthly',
        },
        {
          kind: 'water',
          provider: 'Air Contoh',
          accountNumber: 'DEMO-W-1',
          amount: 45,
          frequency: 'monthly',
        },
        {
          kind: 'assessment',
          provider: 'City council',
          amount: 380,
          frequency: 'half_yearly',
          dueOn: day(26),
        },
      ],
    },
    [gardenPhoto],
  );
  await owned(
    'properties',
    {
      name: 'Studio apartment',
      type: 'apartment',
      usage: 'rented_out',
      address: 'Block B, Menara Contoh, 50000 Kuala Lumpur',
      size: '850 sq ft',
      tenure: 'leasehold',
      leaseEndsOn: yearsAgo(-78, 0),
      owners: [{ memberId: mother, share: 100 }],
      purchasedOn: yearsAgo(5, 10),
      purchasePrice: 380_000,
      rentMonthly: 1_900,
      rentContact: 'Sample Tenant',
      rentPhone: '+60 3-0000 0013',
      rentStartsOn: day(-300),
      rentEndsOn: day(65),
      loanLender: 'Bank Contoh',
      loanMonthly: 1_420,
      loanEndsOn: yearsAgo(-25, 10),
    },
    {
      valuations: [{ valuedOn: day(-200), amount: 415_000, source: 'Property agent' }],
      utilities: [
        {
          kind: 'management',
          provider: 'Menara Contoh',
          amount: 280,
          frequency: 'monthly',
          dueOn: day(8),
        },
      ],
    },
    [cityPhoto],
  );
  await owned(
    'assets',
    {
      name: 'Washing machine',
      category: 'appliance',
      brand: 'Contoh',
      model: 'WM-9',
      serialNumber: 'DEMO-WM-9',
      propertyId: house,
      place: 'Kitchen',
      purchasedOn: yearsAgo(2, 33),
      purchasePrice: 1_899,
      seller: 'Kedai Contoh',
      warrantyUntil: day(33),
      warrantyContact: 'Contoh service, +60 3-0000 0014',
      condition: 'good',
    },
    {
      maintenance: [
        { title: 'New door seal', doneOn: day(-140), cost: 85, contractor: 'Contoh service' },
      ],
    },
  );
  await owned(
    'assets',
    {
      name: 'Gold bracelet',
      category: 'jewellery',
      condition: 'good',
      ownerId: mother,
      propertyId: house,
      place: 'Safe',
      purchasedOn: yearsAgo(6, 0),
      purchasePrice: 4_200,
    },
    { valuations: [{ valuedOn: day(-30), amount: 7_600, source: 'Weight times gold price' }] },
  );
  await owned('assets', {
    name: 'Laptop',
    category: 'electronics',
    condition: 'new',
    brand: 'Contoh',
    ownerId: father,
    propertyId: house,
    place: 'Study',
    purchasedOn: yearsAgo(1, 200),
    purchasePrice: 4_999,
    warrantyUntil: day(200),
  });

  for (const [name, category, place, purchasePrice, condition, months] of [
    ['Fridge', 'appliance', 'Kitchen', 2_799, 'good', 500],
    ['Sofa', 'furniture', 'Living room', 3_200, 'worn', null],
    ['Water heater', 'appliance', 'Bathroom', 480, 'broken', -210],
    ['Drill', 'equipment', 'Store room', 259, 'good', 120],
    ['Bicycle', 'other', 'Garage', 699, 'good', null],
  ] as const) {
    await owned('assets', {
      name,
      category,
      condition,
      propertyId: house,
      place,
      purchasePrice,
      purchasedOn: yearsAgo(2, 10),
      warrantyUntil: months === null ? null : day(months),
      seller: 'Kedai Contoh',
    });
  }

  // Subscriptions
  const subscribe = (
    name: string,
    kind: string,
    amount: number,
    frequency: string,
    renewsOn: string,
    payerId: string,
    more: Record<string, unknown> = {},
  ) => owned('subscriptions', { name, kind, amount, frequency, renewsOn, payerId, ...more });
  await subscribe('Films Contoh', 'streaming', 54.9, 'monthly', day(-11), father, {
    startedOn: yearsAgo(3, 11),
  });
  await subscribe('Family music', 'music', 22.9, 'monthly', day(-4), mother);
  await subscribe('Photo storage', 'storage', 119, 'yearly', day(24), father, {
    notes: 'Cancel on their website, at least a week before.',
  });
  await subscribe('Gym', 'membership', 129, 'monthly', day(-19), mother);
  await subscribe('Newspaper', 'news', 180, 'yearly', day(150), grandfather, {
    endsOn: day(150),
  });

  // Finances
  await owned(
    'finances/savings',
    {
      name: 'Emergency savings',
      kind: 'savings',
      institution: 'Bank Contoh',
      lastDigits: '0000',
      ownerId: father,
      paidIn: 24_000,
    },
    {
      balances: [
        [-390, 24_300],
        [-300, 26_150],
        [-210, 25_400],
        [-120, 29_800],
        [-60, 31_250],
        [-9, 33_900],
      ].map(([offset, amount]) => ({ notedOn: day(offset!), amount })),
    },
  );
  await owned('finances/savings', {
    name: 'Fixed deposit',
    kind: 'fixed_deposit',
    institution: 'Bank Contoh',
    ownerId: mother,
    paidIn: 20_000,
    maturesOn: day(41),
  });
  await owned(
    'finances/savings',
    {
      name: 'Unit trust',
      kind: 'investment',
      institution: 'Amanah Contoh',
      ownerId: mother,
      paidIn: 30_000,
    },
    {
      balances: [
        { notedOn: day(-380), amount: 31_200 },
        { notedOn: day(-15), amount: 34_650 },
      ],
    },
  );
  await owned(
    'finances/savings',
    { name: 'Retirement fund', kind: 'retirement', ownerId: father },
    {
      balances: [
        { notedOn: day(-45), amount: 148_000, note: 'From the yearly statement' },
        { notedOn: day(-225), amount: 139_500 },
        { notedOn: day(-410), amount: 131_200 },
        { notedOn: day(-590), amount: 118_900 },
      ],
    },
  );
  await owned(
    'finances/savings',
    { name: 'Gold coins', kind: 'gold', ownerId: mother, grams: 25, paidIn: 7_500 },
    { balances: [{ notedOn: day(-20), amount: 11_800 }] },
  );
  await owned(
    'finances/loans',
    {
      name: 'Study loan',
      kind: 'education',
      lender: 'Tabung Contoh',
      reference: 'DEMO-SL-1',
      borrowerId: mother,
      amount: 32_000,
      monthly: 280,
      interestRate: 1,
      startsOn: yearsAgo(6, 0),
    },
    {
      payments: [
        { paidOn: day(-5), amount: 280, balanceAfter: 12_460 },
        { paidOn: day(-35), amount: 280, balanceAfter: 12_730 },
        { paidOn: day(-66), amount: 280, balanceAfter: 13_000 },
      ],
    },
  );
  await owned(
    'finances/commitments',
    {
      name: 'Support for grandparents',
      kind: 'support',
      payerId: father,
      amount: 500,
      frequency: 'monthly',
      nextOn: day(12),
    },
    { payments: [{ paidOn: day(-18), amount: 500, nextOn: day(12) }] },
  );
  await owned('finances/commitments', {
    name: 'Piano lessons',
    kind: 'school',
    payee: 'Muzik Contoh',
    payerId: mother,
    amount: 180,
    frequency: 'monthly',
  });
  await owned('finances/commitments', {
    name: 'Phone plan',
    kind: 'phone',
    payee: 'Telefon Contoh',
    payerId: father,
    amount: 148,
    frequency: 'monthly',
    nextOn: day(6),
  });

  // Contacts and emergency information
  const contact = async (kind: string, name: string, more: object, favourite = false) => {
    const id = await owned('contacts', { kind, name, ...more });
    if (favourite) await call('PUT', `/contacts/${id}/favourite`, { favourite });
  };
  await contact('emergency', 'Ambulance, police and fire', { phone: '999' });
  await contact(
    'doctor',
    'Dr Contoh',
    {
      organisation: 'Klinik Keluarga Contoh',
      phone: '+60 3-0000 0021',
      whatsapp: '+60 10-000 0021',
      notes: 'Closed on Friday afternoon.',
    },
    true,
  );
  await contact('hospital', 'Hospital Contoh', {
    phone: '+60 3-0000 0022',
    address: '2 Jalan Contoh, 40000 Shah Alam',
  });
  await contact(
    'relative',
    'Pak Long Karim',
    { phone: '+60 10-000 0023', whatsapp: '+60 10-000 0023', address: 'Alor Setar' },
    true,
  );
  await contact('friend', 'Neighbour Mei', {
    phone: '+60 10-000 0024',
    notes: 'Has a spare key of the house.',
  });
  await contact('school', 'SK Contoh, office', {
    phone: '+60 3-0000 0025',
    email: 'office@example.com',
  });
  await contact('bank', 'Bank Contoh', { phone: '+60 3-0000 0026' });
  await contact('lawyer', 'Puan Demo', {
    organisation: 'Contoh & Partners',
    phone: '+60 3-0000 0027',
    email: 'lawyer@example.com',
  });
  await contact('service', 'Sejuk Contoh', {
    organisation: 'Air conditioners',
    phone: '+60 3-0000 0012',
  });
  for (const [id, name, relationship, phone] of [
    [grandfather, 'Faizal', 'Son', '+60 10-000 0002'],
    [grandmother, 'Faizal', 'Son', '+60 10-000 0002'],
    [father, 'Aisyah', 'Wife', '+60 10-000 0001'],
    [mother, 'Faizal', 'Husband', '+60 10-000 0002'],
    [son, 'Aisyah', 'Mother', '+60 10-000 0001'],
  ] as const) {
    await setList(id, 'emergencyContacts', [{ name, relationship, phone }]);
  }
  const hospital = { hospital: 'Hospital Contoh', hospitalPhone: '+60 3-0000 0022' };
  const doctor = { doctor: 'Dr Contoh', doctorPhone: '+60 3-0000 0021' };
  await owned(
    'emergency',
    {
      memberId: grandfather,
      ...hospital,
      ...doctor,
      cardProvider: 'Pensioner card',
      cardNumber: 'DEMO-PC-1',
      instructions:
        'The spray is in the kitchen drawer on the left.\nHe hears better on the right side.',
      checkedOn: day(-40),
    },
    {
      allergies: [
        { allergen: 'Penicillin', severity: 'severe', reaction: 'Swelling of the face' },
        { allergen: 'Prawns', severity: 'mild', reaction: 'Itching' },
      ],
      conditions: [
        { name: 'High blood pressure', since: yearsAgo(12, 0) },
        { name: 'Angina', since: yearsAgo(4, 0), note: 'Checked twice a year.' },
      ],
      medications: [
        { name: 'Sample tablet A', dosage: 'One every morning' },
        { name: 'Sample spray B', dosage: 'When there is chest pain' },
      ],
    },
  );
  await owned(
    'emergency',
    { memberId: mother, ...hospital, ...doctor, checkedOn: day(-300) },
    { conditions: [{ name: 'Asthma', since: yearsAgo(20, 0) }] },
  );
  await owned('emergency', {
    memberId: son,
    ...hospital,
    instructions: 'The allergy pen is in the red pouch in his school bag.',
    checkedOn: day(-5),
  });

  // Calendar
  const event = (
    kind: string,
    name: string,
    startsOn: string,
    memberIds: string[],
    more: Record<string, unknown> = {},
  ) =>
    owned('calendar/events', {
      kind,
      name,
      startsOn,
      memberIds,
      visibility: 'family',
      repeat: 'none',
      remindDays: 3,
      ...more,
    });
  await event('school', 'School sports day', day(2), [son], {
    startTime: '08:00',
    endTime: '12:30',
    place: 'SK Contoh',
    notes: 'Bring a hat and enough water.',
  });
  await event('medical', 'Heart check-up', day(5), [grandfather], {
    startTime: '10:15',
    place: 'Hospital Contoh, floor 2',
    remindDays: 7,
  });
  await event('vacation', 'Family trip to Langkawi', day(17), [father, mother, son, daughter], {
    endsOn: day(20),
    remindDays: 14,
  });
  await event('school', 'Swimming class', day(-13), [son], {
    startTime: '17:00',
    endTime: '18:00',
    repeat: 'weekly',
    repeatUntil: day(120),
    remindDays: null,
  });
  await event('family', 'Dinner at Tok Wan and Tok Mak', day(-25), [], {
    startTime: '19:30',
    repeat: 'monthly',
    remindDays: 1,
  });
  await event('anniversary', 'Wedding anniversary', yearsAgo(10, -11), [father, mother], {
    repeat: 'yearly',
    remindDays: 14,
  });
  await event('family', 'Buy a present', day(4), [], { visibility: 'private', remindDays: 2 });

  // Notes
  const write = async (
    category: string,
    name: string,
    lines: string[],
    { pinned = false, ...more }: Record<string, unknown> = {},
  ) => {
    const id = await owned('notes', {
      category,
      name,
      body: lines.join('\n'),
      visibility: 'family',
      ...more,
    });
    if (pinned) await call('PUT', `/notes/${id}/pinned`, { pinned });
    return id;
  };
  await write(
    'recipe',
    "Tok Mak's kaya",
    [
      '# You need',
      '- 5 eggs',
      '- 200 g sugar',
      '- 200 ml coconut milk',
      '- 3 pandan leaves',
      '',
      '# How',
      '1. Mix the eggs and sugar.',
      '2. Add the coconut milk and pandan.',
      '3. Stir over **low** heat for 40 minutes.',
      '',
      '> Never stop stirring. _Tok Mak_',
    ],
    { tags: ['breakfast'], memberIds: [grandmother] },
  );
  await write(
    'travel',
    'Packing for Langkawi',
    [
      '- [x] Book the ferry',
      '- [ ] Swimming things',
      '- [ ] Sun cream',
      '- [ ] Chargers',
      '- [ ] Medicines of Tok Wan',
    ],
    { tags: ['langkawi'], memberIds: [father, mother, son, daughter] },
  );
  await write(
    'household',
    'Before we leave the house',
    ['Turn off the **water heater** and the gas.', 'Close the windows upstairs.'],
    { tags: ['home'] },
  );
  await write('idea', 'Ideas for presents', ['- A watch for Abah', '- A scarf for Tok Mak'], {
    visibility: 'private',
  });
  await write(
    'school',
    'School days',
    ['- Monday: uniform and tie', '- Wednesday: sports clothes', '- Friday: library books back'],
    { memberIds: [son] },
  );
  const shopping = await write(
    'shopping',
    'Shopping this week',
    ['- [x] Rice', '- [x] Eggs', '- [ ] Milk', '- [ ] Onions', '- [ ] Washing powder'],
    { tags: ['weekly'], pinned: true },
  );
  await call('PUT', `/notes/${shopping}/favourite`, { favourite: true });

  process.stdout.write('Demo family added.\n');
}

/** Deletes every row of the demo family, whatever tables later phases add. */
async function remove(pool: pg.Pool): Promise<void> {
  const { rows } = await pool.query<{ id: string }>(
    'SELECT family_id AS id FROM users WHERE email = $1',
    [EMAIL],
  );
  const familyId = rows[0]?.id;
  if (!familyId) {
    process.stdout.write('There is no demo family.\n');
    return;
  }
  const files = await pool.query<{ key: string }>(
    `SELECT v.storage_key AS key FROM document_versions v
       JOIN documents d ON d.id = v.document_id WHERE d.family_id = $1
     UNION SELECT storage_key FROM uploads WHERE family_id = $1
     UNION SELECT unnest(ARRAY[storage_key, preview_key, thumbnail_key]) FROM media WHERE family_id = $1
     UNION SELECT photo_key FROM family_members WHERE family_id = $1`,
    [familyId],
  );
  const tables = await pool.query<{ name: string }>(
    `SELECT quote_ident(table_name) AS name FROM information_schema.columns
      WHERE table_schema = current_schema() AND column_name = 'family_id'`,
  );
  await withTransaction(pool, async (db) => {
    let waiting = tables.rows.map(({ name }) => name);
    // Tables that others still refer to are refused at first, and tried again.
    while (waiting.length) {
      const refused: string[] = [];
      for (const name of waiting) {
        await db.query('SAVEPOINT attempt');
        try {
          await db.query(`DELETE FROM ${name} WHERE family_id = $1`, [familyId]);
        } catch (error) {
          if ((error as { code?: string }).code !== '23503') throw error;
          await db.query('ROLLBACK TO SAVEPOINT attempt');
          refused.push(name);
        }
      }
      if (refused.length === waiting.length) {
        throw new Error(`Could not delete from: ${refused.join(', ')}. Nothing was changed.`);
      }
      waiting = refused;
    }
    await db.query('DELETE FROM families WHERE id = $1', [familyId]);
  });
  const root = path.resolve(process.env.STORAGE_ROOT ?? './storage');
  for (const { key } of files.rows) if (key) await unlink(path.join(root, key)).catch(() => {});
  process.stdout.write('Demo family removed.\n');
}

const [command] = process.argv.slice(2);
const removing = command === 'remove';
const config = loadDatabaseConfig({
  ...process.env,
  // The app's own login may not delete people or the activity log.
  ...(removing && {
    DB_USER: process.env.DB_OWNER_USER,
    DB_PASSWORD: process.env.DB_OWNER_PASSWORD,
  }),
});
const pool = createDatabasePool(config, () => undefined);
try {
  await (removing ? remove(pool) : add(pool));
} catch (error) {
  process.stderr.write(`${(error as Error).message}\n`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
