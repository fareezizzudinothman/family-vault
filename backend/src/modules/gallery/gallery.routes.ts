import { pipeline } from 'node:stream/promises';
import express, { Router, type Request, type Response } from 'express';
import { clientOf, getAuth, requirePermission } from '../../middleware/authentication.js';
import type { LocalStorageService } from '../../services/storage/local-storage.service.js';
import { AppError } from '../../utils/app-error.js';
import { readUpload } from '../../utils/upload.js';
import { idParam, validate } from '../../utils/validate.js';
import * as schemas from './gallery.schemas.js';
import type { FileKind, GalleryService } from './gallery.service.js';

const POSTER_MAX_BYTES = 5 * 1024 * 1024;

export function galleryRoutes(gallery: GalleryService, storage: LocalStorageService): Router {
  const router = Router();
  const view = requirePermission('gallery.view');
  const manage = requirePermission('gallery.manage');

  router.get('/albums', view, async (req, res) => {
    res.json({ data: { albums: await gallery.listAlbums(getAuth(req)) } });
  });
  router.post('/albums', view, manage, async (req, res) => {
    const input = validate(schemas.albumSchema, req.body);
    const id = await gallery.createAlbum(getAuth(req), input, clientOf(req).ip);
    res.status(201).json({ data: { id } });
  });
  router.get('/albums/:id', view, async (req, res) => {
    res.json({ data: { album: await gallery.findAlbum(getAuth(req), idParam(req)) } });
  });
  router.put('/albums/:id', view, manage, async (req, res) => {
    const { version, ...input } = validate(schemas.albumUpdateSchema, req.body);
    await gallery.updateAlbum(getAuth(req), idParam(req), version, input, clientOf(req).ip);
    res.status(204).end();
  });
  router.delete('/albums/:id', view, manage, async (req, res) => {
    await gallery.deleteAlbum(getAuth(req), idParam(req), clientOf(req).ip);
    res.status(204).end();
  });
  router.post('/albums/:id/media', view, manage, async (req, res) => {
    const { mediaIds } = validate(schemas.albumMediaSchema, req.body);
    const added = await gallery.addToAlbum(getAuth(req), idParam(req), mediaIds);
    res.json({ data: { added } });
  });
  router.delete('/albums/:id/media/:mediaId', view, manage, async (req, res) => {
    await gallery.removeFromAlbum(getAuth(req), idParam(req), idParam(req, 'mediaId'));
    res.status(204).end();
  });

  router.get('/', view, async (req, res) => {
    const filter = validate(schemas.listSchema, req.query);
    res.json({ data: await gallery.list(getAuth(req), filter) });
  });
  router.post('/', view, manage, async (req, res) => {
    const options = validate(schemas.uploadSchema, req.query);
    const { name, size } = readUpload(req);
    const { ip } = clientOf(req);
    const result = await gallery.upload(getAuth(req), req, name, size, options, ip);
    res.status(result.duplicate ? 200 : 201).json({ data: result });
  });
  router.get('/:id', view, async (req, res) => {
    res.json({ data: { media: await gallery.get(getAuth(req), idParam(req)) } });
  });
  router.put('/:id', view, manage, async (req, res) => {
    const { version, ...input } = validate(schemas.mediaSchema, req.body);
    await gallery.update(getAuth(req), idParam(req), version, input, clientOf(req).ip);
    res.status(204).end();
  });
  router.put(
    '/:id/poster',
    view,
    manage,
    express.raw({ type: ['image/jpeg', 'image/webp', 'image/png'], limit: POSTER_MAX_BYTES }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body)) {
        throw new AppError(415, 'INVALID_PHOTO', 'Send a JPEG, PNG or WebP picture.');
      }
      await gallery.setPoster(getAuth(req), idParam(req), req.body);
      res.status(204).end();
    },
  );

  for (const kind of ['original', 'preview', 'thumbnail'] as const) {
    router.get(`/:id/${kind}`, view, (req: Request, res: Response) => sendFile(req, res, kind));
  }

  async function sendFile(req: Request, res: Response, kind: FileKind): Promise<void> {
    const { download } = validate(schemas.downloadSchema, req.query);
    const save = download && kind === 'original';
    const { ip } = clientOf(req);
    const file = await gallery.file(getAuth(req), idParam(req), kind, save, ip);
    const size = await storage.sizeOf(file.key);
    if (save) res.attachment(file.originalName);
    res.set({
      'Content-Type': file.mimeType,
      'Accept-Ranges': 'bytes',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    });
    // Browsers load videos in parts; Safari does not play them otherwise.
    const ranges = req.range(size, { combine: true });
    if (ranges === -1) {
      res.status(416).set('Content-Range', `bytes */${size}`).end();
      return;
    }
    const range = Array.isArray(ranges) && ranges.length === 1 ? ranges[0] : undefined;
    if (range) {
      res.status(206).set('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
    }
    res.set('Content-Length', String(range ? range.end - range.start + 1 : size));
    const { stream } = await storage.getFile(file.key, range);
    await pipeline(stream, res).catch((error: NodeJS.ErrnoException) => {
      // Normal when someone jumps to another place in a video.
      if (error.code !== 'ERR_STREAM_PREMATURE_CLOSE') throw error;
    });
  }

  router.put('/:id/favourite', view, async (req, res) => {
    await gallery.setFavourite(getAuth(req), idParam(req), true);
    res.status(204).end();
  });
  router.delete('/:id/favourite', view, async (req, res) => {
    await gallery.setFavourite(getAuth(req), idParam(req), false);
    res.status(204).end();
  });
  router.post('/:id/trash', view, manage, async (req, res) => {
    await gallery.setTrashed(getAuth(req), idParam(req), true, clientOf(req).ip);
    res.status(204).end();
  });
  router.post('/:id/restore', view, manage, async (req, res) => {
    await gallery.setTrashed(getAuth(req), idParam(req), false, clientOf(req).ip);
    res.status(204).end();
  });
  router.delete('/:id', view, manage, async (req, res) => {
    await gallery.deleteForever(getAuth(req), idParam(req), clientOf(req).ip);
    res.status(204).end();
  });

  return router;
}
