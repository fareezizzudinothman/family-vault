---
name: export-tree
description: Change or debug saving the Family Vault family tree as an image or PDF. Use when an export is blank, cut off or blurred, or when another page needs PNG or PDF export.
---

# Export the tree

Code: `frontend/src/js/utils/export-image.js`. Everything happens in the browser; nothing is uploaded.

- The SVG is drawn on a canvas, then saved as PNG, or as a JPEG inside a one-page A4 PDF made by `createPdf`.
- Elements need colours as attributes. Styles from the stylesheet are not part of the export.
- Pictures must be data URLs. A saved SVG cannot load anything from the server.
- `data-width` and `data-height` on the SVG give its size without zoom.
- Exports are limited to 8000 pixels per side, because browsers fail on larger canvases.

Tests: `npx vitest run tests/unit/family-tree.test.ts -t PDF`, `npx playwright test tree`.
