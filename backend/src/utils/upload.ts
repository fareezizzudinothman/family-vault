import path from 'node:path';
import type { Request } from 'express';
import { AppError } from './app-error.js';

/** Checks the headers of a request whose body is a file: `X-File-Name` and its size. */
export function readUpload(req: Request): { name: string; size: number } {
  if (!req.is('application/octet-stream')) {
    throw new AppError(415, 'INVALID_REQUEST', 'Send the file as application/octet-stream.');
  }
  // Refusing by announced size gives a clear answer; stopping halfway breaks the connection.
  const size = Number(req.get('Content-Length') ?? NaN);
  if (!Number.isSafeInteger(size)) {
    throw new AppError(411, 'LENGTH_REQUIRED', 'The size of the file is missing.');
  }
  return { name: fileName(req), size };
}

/** The original name, without folders or control characters. */
function fileName(req: Request): string {
  const invalid = new AppError(400, 'INVALID_NAME', 'The file name is missing or not valid.');
  let name: string;
  try {
    name = decodeURIComponent(req.get('X-File-Name') ?? '');
  } catch {
    throw invalid;
  }
  // eslint-disable-next-line no-control-regex
  name = path.posix.basename(name.replaceAll('\\', '/')).replace(/[\u0000-\u001f\u007f]/g, '');
  name = name.normalize('NFC').trim();
  if (!name || name.length > 255) throw invalid;
  return name;
}
