import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import sharp from 'sharp';
import { AppShellService } from '../../backend/src/modules/app-shell/app-shell.service.js';
import { createTestApp } from '../helpers/app.js';

let test: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  test = await createTestApp();
});
afterAll(() => test.close());

async function shell() {
  const { text, headers } = await request(test.app).get('/sw.js').expect(200);
  const [first] = text.split('\n');
  const list = JSON.parse(first!.slice('self.SHELL = '.length, -1)) as {
    build: string;
    files: string[];
  };
  return { ...list, text, headers };
}

it('lists every file of the app, and all of them exist', async () => {
  const { files, headers } = await shell();
  expect(headers['content-type']).toContain('text/javascript');
  expect(headers['cache-control']).toBe('no-cache');
  expect(files).toEqual(
    expect.arrayContaining(['/', '/manifest.json', '/src/js/main.js', '/src/css/main.css']),
  );
  expect(files.length).toBeGreaterThan(100);
  const statuses = await Promise.all(
    files.map(async (file) => (await request(test.app).get(file)).status),
  );
  expect(new Set(statuses)).toEqual(new Set([200]));
});

it('never lists anything private', async () => {
  const { files } = await shell();
  expect(files.filter((file) => /^\/(api|storage|vendor)|\.env|sw\.js/.test(file))).toEqual([]);
});

it('has the same version everywhere, and a new one after any change', async () => {
  const { build } = await shell();
  const answer = await request(test.app).get('/version.json').expect(200);
  expect(answer.body).toEqual({
    version: expect.stringMatching(/^\d+\.\d+\.\d+$/) as string,
    build,
  });
  expect(answer.headers['cache-control']).toBe('no-cache');

  const folder = await mkdtemp(path.join(tmpdir(), 'family-vault-shell-'));
  await cp('apps/frontend', folder, { recursive: true });
  const read = async () =>
    (await new AppShellService(folder, path.resolve('package.json')).describe()).build;
  expect(await read()).toBe(build);
  await writeFile(path.join(folder, 'src/css/main.css'), 'body {}');
  const changed = await read();
  expect(changed).not.toBe(build);
  await writeFile(path.join(folder, 'public/sw.js'), '// changed');
  expect(await read()).not.toBe(changed);
  await rm(folder, { recursive: true });
});

it('describes an app that can be installed', async () => {
  const answer = await request(test.app).get('/manifest.json').expect(200);
  const manifest = answer.body as { display: string; icons: { src: string; sizes: string }[] };
  expect(manifest.display).toBe('standalone');
  for (const { src, sizes } of manifest.icons.filter(({ src }) => src.endsWith('.png'))) {
    const picture = (await request(test.app).get(src).expect(200)).body as Buffer;
    const { width, height } = await sharp(picture).metadata();
    expect(`${width}x${height}`).toBe(sizes);
  }
});
