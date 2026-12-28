# Look and feel

The design is a metro map of the family. Every section is a line with its own colour, and every page, card and event is a stop on it. Pictures: [the redesign report](../ui-ux/FINAL_REDESIGN_REPORT.md).

## Colours and type

- A `tone-` class sets the colour of a section. `--line` and `--on-line` are for solid surfaces and the text on them, `--tone` for text and drawings on a normal surface, `--lamp` for night blue. Use these and no fixed colours.
- Night blue (`--night`) is the menu, the map, the departure board and the photo stage, in light and dark mode.
- The typeface is Barlow (Open Font License), served by the app itself.

## Where things are

- `frontend/src/css/`: `main.css` has the colours and shared parts, `layout.css` the frame, `dashboard.css` the start page.
- `frontend/src/js/components/`: one folder per component, with its script and styles together. A new style sheet also needs a line in `index.html`.
  - `page-header`: the sign on top of every page, `pageHeader()`, and `withStops()` for long pages.
  - `navigation`: the menu as a route, with a train that travels to the current page.
  - `route-map`: the map on the start page.
  - `person-card`, `vault`, `gallery`, `family-tree` and `gate` (the pages before logging in).
  - `cards`, `tabs`, `timeline`, `charts`, `upload`, `modal`, `drawer`, `wizard`, `toast`, `dropdown`.
  - `animations` has all movement (`animations.css`), counting numbers and the house.
  - Parts without styles of their own, such as `form.js` and `icons.js`, are directly in `components/`.

## Layout

- Up to 48rem the menu is a bar at the bottom, up to 72rem a narrow route at the side, above that a wide one.
- `split` puts a wide and a narrow part next to each other. A page with only a form stays narrow.

## Movement

- Pages are animated when they are opened, not after saving. Only the trains on the map, the clouds, the trees and the mark around the chosen person in the family tree keep moving.
- People who ask their device for less motion see no movement at all.

## Comparing designs

`npm run test:db`, then `npm run screenshots -- <folder>` takes a picture of every page in four sizes and themes. It uses a temporary database with made-up people, and fails when a page has an error or is wider than the screen.
