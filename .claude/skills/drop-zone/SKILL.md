---
name: drop-zone
description: Change or reuse the file field with drag and drop and the upload progress bar in Family Vault. Use when dropped files are ignored, or another form needs files.
---

# Drop zone

Code: `apps/frontend/src/js/components/upload/`.

- `dropZone(input)` adds dropping and a list of chosen files to a normal file field. Use its `clear()` to empty the field.
- It also has the camera button on phones: skill `camera-upload`.
- `uploadProgress()` gives a bar: `step(index, total, message)` and `end(message)`.
- It only helps choosing. The server decides which files are accepted: see the `upload-document` and `upload-media` skills.

Tests: `npm run test:e2e -- gallery documents`.
