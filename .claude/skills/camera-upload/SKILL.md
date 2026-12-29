---
name: camera-upload
description: Change or reuse the "Take a photo" button beside file fields in Family Vault. Use when the camera does not open, a photo is missing or has a wrong name, or another form needs the camera.
---

# Camera

Code: `cameraButton()` in `apps/frontend/src/js/components/upload/upload.js`.

- `dropZone(input)` already has it if the field accepts JPEG. For a plain file field, add `cameraButton(input, 'user')` for the front camera or without the second value for the back one.
- The photo is put into the normal field and a `change` event follows, so the form needs nothing else. With `multiple` it is added to the others, otherwise it replaces the file.
- It asks for JPEG, so iPhones do not send HEIC.
- Shown only with `pointer: coarse`. Computers open a file window instead of a camera.

Tests: `npm run test:e2e -- app.spec`.
