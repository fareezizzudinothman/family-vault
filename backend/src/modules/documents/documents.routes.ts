import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Router, type Request } from 'express';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import { isInline } from '../../services/storage/file-type.js';
import { AppError } from '../../utils/app-error.js';
import { idParam, validate } from '../../utils/validate.js';
import * as schemas from './documents.schemas.js';
import type { DocumentsService } from './documents.service.js';

export function documentsRoutes(documents: DocumentsService): Router {
  const router = Router();
  const view = requirePermission('documents.view');
  const manage = requirePermission('documents.manage');

  router.get('/', view, async (req, res) => {
    const filter = validate(schemas.listSchema, req.query);
    res.json({ data: await documents.list(getAuth(req), filter) });
  });

  // The request body is the file itself. Its name is in a header, not in the address.
  router.post('/uploads', view, manage, async (req: Request, res) => {
    if (!req.is('application/octet-stream')) {
      throw new AppError(415, 'INVALID_REQUEST', 'Send the file as application/octet-stream.');
    }
    // Refusing by announced size gives a clear answer; stopping halfway breaks the connection.
    const size = Number(req.get('Content-Length') ?? NaN);
    if (!Number.isSafeInteger(size)) {
      throw new AppError(411, 'LENGTH_REQUIRED', 'The size of the file is missing.');
    }
    const upload = await documents.receive(getAuth(req), req, fileName(req), size);
    res.status(201).json({ data: { upload } });
  });

  router.post('/', view, manage, async (req, res) => {
    const input = validate(schemas.createSchema, req.body);
    const id = await documents.create(getAuth(req), input, clientOf(req).ip);
    res.status(201).json({ data: { id } });
  });

  router.get('/:id', view, async (req, res) => {
    res.json({ data: { document: await documents.get(getAuth(req), idParam(req)) } });
  });

  router.put('/:id', view, manage, async (req, res) => {
    const { version, ...details } = validate(schemas.updateSchema, req.body);
    await documents.update(getAuth(req), idParam(req), version, details, clientOf(req).ip);
    res.status(204).end();
  });

  router.post('/:id/versions', view, manage, async (req, res) => {
    const input = validate(schemas.newVersionSchema, req.body);
    await documents.addVersion(getAuth(req), idParam(req), input, clientOf(req).ip);
    res.status(201).json({ data: { created: true } });
  });

  router.get('/:id/content', view, async (req, res) => {
    const { number, download } = validate(schemas.contentSchema, req.query);
    const auth = getAuth(req);
    const file = await documents.open(auth, idParam(req), number, download, clientOf(req).ip);
    const disposition = !download && isInline(file.mimeType) ? 'inline' : 'attachment';
    res.attachment(file.originalName);
    res.set({
      'Content-Disposition': res.get('Content-Disposition')!.replace(/^attachment/, disposition),
      'Content-Type': file.mimeType,
      'Content-Length': String(file.size),
      // If opened directly, the file can neither run scripts nor load anything.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    });
    await pipeline(file.stream, res);
  });

  router.post('/:id/trash', view, manage, async (req, res) => {
    await documents.setTrashed(getAuth(req), idParam(req), true, clientOf(req).ip);
    res.status(204).end();
  });
  router.post('/:id/restore', view, manage, async (req, res) => {
    await documents.setTrashed(getAuth(req), idParam(req), false, clientOf(req).ip);
    res.status(204).end();
  });
  router.delete('/:id', view, manage, async (req: Request, res) => {
    await documents.deleteForever(getAuth(req), idParam(req), clientOf(req).ip);
    res.status(204).end();
  });

  return router;
}

/** The original name from the X-File-Name header, without folders or control characters. */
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
