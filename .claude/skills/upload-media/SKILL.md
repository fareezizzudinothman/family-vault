---
name: upload-media
description: Change or debug adding photos and videos in Family Vault, including accepted types, dates, thumbnails, compression, size limits and duplicates. Use when a photo or video is refused, has no thumbnail, or is turned the wrong way.
---

# Upload media

`GalleryService.upload` streams the file to `temp/`, checks its real type (`detectMediaType`), makes copies (`gallery/image.ts`), moves the original, then saves the record. Any failure removes everything written.

- Date: EXIF, otherwise the file date sent by the browser, otherwise now.
- The original is never changed. Copies are turned upright and hold no hidden data.
- Video thumbnails come from the browser (`apps/frontend/src/js/utils/video-poster.js`). A browser that cannot play the video makes none.
- HEIC is refused because sharp cannot decode it.
- Limits: `maxFileSizeMb` for photos, `maxVideoSizeMb` for videos, in Settings.
- `apps/tests/fixtures/clip.webm` is a generated two-second clip.
