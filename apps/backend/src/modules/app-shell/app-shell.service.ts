import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

/** What the browser may keep: code, styles, fonts and symbols. Never anything from /api. */
const KEPT = new Set(['.html', '.js', '.css', '.woff2', '.svg', '.png', '.json']);
const REFRESH_MS = 10_000;

interface Shell {
  version: string;
  /** Changes with every change of any file, so nobody has to remember to raise a number. */
  build: string;
  /** Addresses, as the browser asks for them. */
  files: string[];
  worker: string;
}

/** Lists the public files of the app for the service worker, which works without a connection. */
export class AppShellService {
  private current?: { shell: Promise<Shell>; until: number };

  constructor(
    private readonly frontendRoot: string,
    private readonly packageFile: string,
  ) {}

  describe(): Promise<Shell> {
    if (!this.current || this.current.until < Date.now()) {
      const shell = this.read();
      this.current = { shell, until: Date.now() + REFRESH_MS };
      shell.catch(() => (this.current = undefined));
    }
    return this.current.shell;
  }

  async serviceWorker(): Promise<string> {
    const { build, files, worker } = await this.describe();
    return `self.SHELL = ${JSON.stringify({ build, files })};\n${worker}`;
  }

  private async read(): Promise<Shell> {
    const [pages, source, info] = await Promise.all([
      this.list('public', ''),
      this.list('src', '/src'),
      readFile(this.packageFile, 'utf8'),
    ]);
    const { version } = JSON.parse(info) as { version: string };
    const found = [...pages, ...source].sort((a, b) => (a.address < b.address ? -1 : 1));
    const contents = await Promise.all(found.map(({ file }) => readFile(file)));
    const hash = createHash('sha256').update(version);
    found.forEach(({ address }, index) => hash.update(`\n${address}\n`).update(contents[index]!));
    const worker = found.findIndex(({ address }) => address === '/sw.js');
    return {
      version,
      build: hash.digest('hex').slice(0, 12),
      files: [
        ...found
          .map(({ address }) => (address === '/index.html' ? '/' : address))
          .filter((address) => address !== '/sw.js'),
        '/version.json',
      ],
      worker: contents[worker]!.toString('utf8'),
    };
  }

  private async list(folder: string, prefix: string) {
    const root = path.join(this.frontendRoot, folder);
    const entries = await readdir(root, { recursive: true, withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && KEPT.has(path.extname(entry.name)))
      .map((entry) => {
        const file = path.join(entry.parentPath, entry.name);
        return {
          file,
          address: `${prefix}/${path.relative(root, file).split(path.sep).join('/')}`,
        };
      });
  }
}
