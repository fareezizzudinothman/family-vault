---
name: photo-gallery
description: Change or debug the Family Vault photo and video gallery, including the timeline, filters, favourites, privacy and trash. Use when a photo is missing or hidden, sorted under the wrong date, or when adding a field or category.
---

# Photo gallery

Code: `apps/backend/src/modules/gallery/`, `apps/frontend/src/pages/gallery.page.js`. API: `docs/api/gallery.md`.

- Every query that finds items uses `VISIBLE_MEDIA`, and albums `VISIBLE_ALBUM`. Never read either without it.
- `taken_at` has no time zone: it is the camera's clock. Do not convert it.
- Hidden items must not appear in counts, covers, tags or duplicates. The activity log holds no captions or titles.
- A new category needs `CATEGORIES` in the schemas and the page, plus a patch for the check constraint.
- Picture requests have their own rate limit; see `isPicture` in `middleware/security.ts`.

Tests: `npm test -- integration/gallery.test.ts`, `npm run test:e2e -- gallery`.
