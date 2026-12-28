# Look and feel

Values and rules: [design system](../ui-ux/DESIGN_SYSTEM.md). Pictures: [redesign report](../ui-ux/FINAL_REDESIGN_REPORT.md).

## Where things are

- `frontend/src/css/`: `tokens.css` has colours, type and shape, `main.css` the shared parts, `layout.css` the frame, `dashboard.css` the start page.
- `frontend/src/js/components/`: one folder per component, with its script and styles together. A new style sheet also needs a line in `index.html`. Parts without styles, such as `form.js` and `icons.js`, are directly in `components/`.

## A new module

1. An entry in `NAV` (`main.js`) with a group, a symbol and a `tone-` class in `tokens.css`.
2. `pageHeader()` on every page, then the layout that suits the content: a table for policies and vehicles, a grid for pictures, a list with categories for papers.
3. Its dates in `collectDue()` on the start page, and a key figure there if it has one.
4. Samples in the demo family, and its pages in `scripts/ui-screenshots.ts`.

## Comparing designs

`npm run test:db`, then `npm run screenshots -- <folder>` takes a picture of every page in four sizes and themes, and of the windows and panels. It uses a temporary database with made-up people, and fails when a page has an error or is wider than the screen.
