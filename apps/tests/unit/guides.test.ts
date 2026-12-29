import { readdir, readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { ALL_PERMISSIONS } from '../../backend/src/modules/users/permissions.js';
import { findGuide, GUIDES } from '../../frontend/src/js/core/guides.js';

const SOURCE = 'apps/frontend/src';
const topics = GUIDES.flatMap((guide) => guide.topics);

it('explains every page', async () => {
  const main = await readFile(`${SOURCE}/js/main.js`, 'utf8');
  const patterns = [...main.matchAll(/\/\^(\\\/.*?)\$\/,/g)].map(([, pattern]) => pattern!);
  expect(patterns.length).toBeGreaterThan(40);
  const pages = patterns.flatMap((pattern) => {
    const path = pattern
      .replaceAll('\\/', '/')
      .replaceAll('([\\da-f-]{36})', ':id')
      .replace('(\\d{4}-\\d{2}-\\d{2})', ':date')
      .replace('(\\d{4}-\\d{2})', ':month')
      .replace('(\\d{4})', ':year');
    // One address for several kinds, such as `/finances/(savings|loans)/new`.
    const kinds = /(?<!\(\?:\/)\((\w+(?:\|\w+)+)\)/.exec(path);
    if (kinds) return kinds[1]!.split('|').map((kind) => path.replace(kinds[0], kind));
    const [base, tabs] = path.split('(?:/(');
    return tabs
      ? [
          base!,
          ...tabs
            .replace('))?', '')
            .split('|')
            .map((t) => `${base}/${t}`),
        ]
      : [path];
  });
  const paths = GUIDES.flatMap((guide) => guide.paths);
  expect(pages.filter((page) => !paths.includes(page))).toEqual([]);
  expect(new Set(paths).size).toBe(paths.length);
});

it('names only buttons and permissions that exist', async () => {
  const files = (await readdir(SOURCE, { recursive: true })).filter(
    (name) => name.endsWith('.js') && !name.endsWith('guides.js'),
  );
  const code = (
    await Promise.all(files.map((name) => readFile(`${SOURCE}/${name}`, 'utf8')))
  ).join();
  const texts = topics.flatMap((topic) => topic.steps ?? [topic.text!]);
  const names = texts.flatMap((text) => [...text.matchAll(/"([^"]+)"/g)].map(([, name]) => name!));
  expect(names.length).toBeGreaterThan(80);
  const exists = (name: string) =>
    code.includes(`'${name}'`) ||
    code.includes(`>${name}<`) ||
    // Lists of records make their own button from the name of a record.
    code.includes(`item: '${name.replace('Add ', '')}'`);
  expect(names.filter((name) => !exists(name))).toEqual([]);
  // An odd quote would mark the wrong words.
  expect(texts.filter((text) => text.split('"').length % 2 === 0)).toEqual([]);
  const known: string[] = ALL_PERMISSIONS;
  expect(topics.filter(({ needs }) => needs && !known.includes(needs))).toEqual([]);
});

it('leaves out what someone may not do', () => {
  const id = '0f4eb62d-9546-4bd4-91d7-1c023e83b7dc';
  const titles = (permissions?: string[]) =>
    findGuide(`/vehicles/${id}`, permissions).topics.map(({ title }) => title);
  expect(titles(['vehicles.manage'])).toContain('Road tax');
  expect(titles()).toEqual(['Mileage', 'Loan']);
  expect(findGuide('/calendar/2027-01').title).toBe('Calendar');
  expect(findGuide('/calendar/year/2027').title).toBe('Calendar');
  expect(findGuide('/calendar/events/new/2027-01-31').title).toBe('The form for an event');
  expect(findGuide('/unknown').title).toBe('Start page');
});
