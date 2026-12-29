---
name: inline-edit
description: Let people change a short text where it stands in Family Vault, such as the caption of a photo. Use for one field that is changed often.
---

# Inline edit

`inlineEdit({ label, value, empty, maxlength, onSave })` in `apps/frontend/src/js/components/inline-edit/`.

- `onSave(text)` saves and draws the page again. An error it throws is shown below the field.
- The API expects all fields of a record with its version, so send the others unchanged (`saveCaption` in `gallery.page.js`).
- For more than one field use a drawer.

Test: `npm run test:e2e -- gallery`.
