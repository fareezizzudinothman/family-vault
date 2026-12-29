const TIMEOUT_MS = 8000;
const SIZE = 800;

/**
 * Draws one frame of a video file as a JPEG. Null if this browser cannot play it; the
 * video is then shown without a picture.
 */
export async function createPoster(file) {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const wait = (event) =>
    new Promise((resolve, reject) => {
      video.addEventListener(event, resolve, { once: true });
      video.addEventListener('error', () => reject(new Error('Not playable')), { once: true });
      setTimeout(() => reject(new Error('Too slow')), TIMEOUT_MS);
    });
  try {
    const ready = wait('loadeddata');
    video.src = url;
    await ready;
    // The first frame is often black.
    const found = wait('seeked');
    video.currentTime = Math.min(1, (Number.isFinite(video.duration) ? video.duration : 0) / 2);
    await found;
    const scale = Math.min(1, SIZE / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  } catch {
    return null;
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
