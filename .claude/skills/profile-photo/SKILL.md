---
name: profile-photo
description: Change or debug Family Vault profile photo upload and display. Use when a photo is refused, looks wrong, or when reusing image processing.
---

# Profile photo

Code: `backend/src/modules/members/photo.ts`, `setPhoto` in `members.service.ts`.

- Accepts JPEG, PNG and WebP up to 15 MB. The file is decoded, so a renamed file is refused.
- Saves a 512 x 512 WebP. Drawing it again removes hidden data such as GPS coordinates. Keep that.
- Order: save the new file, update the database, then remove the old file. If the database fails, the new file is removed.
- Photos are served only through `/api/members/:id/photo`, after a permission check.

Tests: `npx vitest run tests/integration/members.test.ts -t photos`.
