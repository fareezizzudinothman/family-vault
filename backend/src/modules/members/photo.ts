import sharp, { type ResizeOptions } from 'sharp';
import { AppError } from '../../utils/app-error.js';

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PHOTO_MAX_BYTES = 15 * 1024 * 1024;
const SIZE = 512;
const FORMATS = new Set(['jpeg', 'png', 'webp']);

/**
 * Turns an upload into a small square WebP. Decoding the image proves that it really is
 * one, and drawing it again removes hidden data such as the place where it was taken.
 */
export const createProfilePhoto = (data: Buffer): Promise<Buffer> =>
  redraw(data, { fit: 'cover', position: 'attention' }, SIZE);

/** The same for a logo, but keeping its whole shape on a transparent background. */
export const createLogo = (data: Buffer): Promise<Buffer> =>
  redraw(data, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }, 192);

async function redraw(data: Buffer, options: ResizeOptions, size: number): Promise<Buffer> {
  try {
    const image = sharp(data, { limitInputPixels: 100_000_000, failOn: 'error' });
    const { format } = await image.metadata();
    if (!FORMATS.has(format)) throw new Error('Unsupported format');
    return await image.rotate().resize(size, size, options).webp({ quality: 82 }).toBuffer();
  } catch {
    throw new AppError(400, 'INVALID_PHOTO', 'This file is not a usable JPEG, PNG or WebP photo.');
  }
}
