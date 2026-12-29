---
name: ui-screenshots
description: Take pictures of every Family Vault page in desktop, tablet, phone and dark mode with made-up people. Use before and after changing the design, or to look for pages that are too wide or have errors.
---

# Screenshots

Code: `apps/scripts/ui-screenshots.ts`. Run `npm run test:db`, then `npm run screenshots -- <folder>`.

- It starts its own server with a temporary database and the demo family. Never take pictures of the real database for the documentation: the repository is public.
- It fails when a page logs an error or is wider than the screen.
- Add new pages to `PAGES`. `{found}` opens the first matching link of the page before.
- Windows, drawers and menus are in `OVERLAYS`.
- Look at the pictures. The script cannot judge a design.

The pictures in `README.md` are made from the same folder: `node --import tsx apps/scripts/readme-images.ts <folder>`. A new module needs an entry in `SCENES` and a section in the README.

Only some pages: `npm run screenshots -- <folder> calendar,reminders`.
