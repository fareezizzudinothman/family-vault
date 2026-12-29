import readExif from 'exif-reader';
import sharp, { type Sharp } from 'sharp';
import { AppError } from '../../utils/app-error.js';

const PREVIEW_SIZE = 2048;
const THUMBNAIL_SIZE = 400;

export interface ProcessedPhoto {
  preview: Buffer;
  thumbnail: Buffer;
  width: number;
  height: number;
  takenAt: string | null;
}

/**
 * Makes a compressed copy for the screen and a square thumbnail. Both are drawn again, so
 * they hold no hidden data such as the location. `source` is a path or the image itself.
 */
export async function processPhoto(source: string | Buffer): Promise<ProcessedPhoto> {
  try {
    const image = sharp(source, { failOn: 'error' });
    const { exif, autoOrient } = await image.metadata();
    const [preview, thumbnail] = await Promise.all([
      image
        .clone()
        .autoOrient()
        .resize(PREVIEW_SIZE, PREVIEW_SIZE, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer(),
      createThumbnail(image.clone()),
    ]);
    return { preview, thumbnail, ...autoOrient, takenAt: exif ? dateFromExif(exif) : null };
  } catch {
    throw new AppError(415, 'UNSUPPORTED_FILE', 'This picture is damaged or not supported.');
  }
}

/** For the picture of a video, which the browser makes. */
export async function processPoster(data: Buffer): Promise<Buffer> {
  try {
    return await createThumbnail(sharp(data, { failOn: 'error' }));
  } catch {
    throw new AppError(400, 'INVALID_PHOTO', 'This is not a usable picture.');
  }
}

const createThumbnail = (image: Sharp): Promise<Buffer> =>
  image
    .autoOrient()
    .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: 'cover' })
    .webp({ quality: 75 })
    .toBuffer();

/** The camera's clock, `YYYY-MM-DDTHH:MM:SS`, or null if missing or impossible. */
function dateFromExif(exif: Buffer): string | null {
  try {
    const { Photo, Image } = readExif(exif);
    const date = Photo?.DateTimeOriginal ?? Image?.DateTime;
    // The library puts the camera's clock into the UTC fields.
    const text = date instanceof Date ? date.toISOString().slice(0, 19) : '';
    // Cameras without a set clock report years such as 1970 or 0000.
    return text > '1980-01-02' && text < '2200' ? text : null;
  } catch {
    return null;
  }
}
