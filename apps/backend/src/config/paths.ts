import { existsSync } from 'node:fs';
import path from 'node:path';

/** Walks up to package.json, so it works from both the source tree and dist/. */
function findProjectRoot(start: string): string {
  let dir = start;
  while (!existsSync(path.join(dir, 'package.json'))) {
    const parent = path.dirname(dir);
    if (parent === dir) throw new Error('Project root not found');
    dir = parent;
  }
  return dir;
}

export const PROJECT_ROOT = findProjectRoot(import.meta.dirname);
export const PACKAGE_FILE = path.join(PROJECT_ROOT, 'package.json');
/** PDF.js, served to the browser for previews. */
export const PDFJS_ROOT = path.join(PROJECT_ROOT, 'node_modules/pdfjs-dist');
export const FRONTEND_ROOT = path.join(PROJECT_ROOT, 'apps/frontend');
