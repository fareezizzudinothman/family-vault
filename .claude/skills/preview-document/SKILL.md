---
name: preview-document
description: Change or debug document previews in Family Vault, including PDF.js, images and text. Use when a preview is blank, a PDF does not open, or a new type should be shown in the page.
---

# Preview a document

Code: `apps/frontend/src/js/components/file-preview.js`. Files come from `GET /api/documents/:id/content`.

- PDF.js is served from `node_modules/pdfjs-dist` under `/vendor/pdfjs`. It shows one page at a time to save memory on phones.
- - and − enlarge the page up to three times inside its own scrolling area. `MAX_PIXELS` is the limit of iPhones.
- The content security policy blocks WebAssembly. PDF.js then uses its JavaScript decoders for scanned images. Do not loosen the policy for this.
- Only types marked `inline` in `file-type.ts` open in the browser. The response also has a sandbox policy.

Tests: `npm run test:e2e -- documents`. It checks that a page is really drawn, also for JPEG 2000 scans.
