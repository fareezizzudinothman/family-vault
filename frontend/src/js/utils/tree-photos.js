import { photoUrl } from '../services/members.service.js';

const SIZE = 192;

/**
 * Loads the photos as small data URLs. A saved picture of the tree cannot load anything
 * from the server, so the photos must be part of the drawing itself.
 * @returns {Promise<Map<string, string>>} by person; photos that cannot be loaded are missing
 */
export async function loadPhotos(members) {
  const photos = new Map();
  await Promise.all(
    members
      .filter(({ hasPhoto }) => hasPhoto)
      .map(async ({ id }) => {
        try {
          const response = await fetch(photoUrl(id));
          if (response.ok) photos.set(id, await shrink(await response.blob()));
        } catch {
          // The initials stay.
        }
      }),
  );
  return photos;
}

async function shrink(blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, SIZE, SIZE);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.9);
}
