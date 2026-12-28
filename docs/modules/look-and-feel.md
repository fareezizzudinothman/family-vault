# Look and feel

- `frontend/src/css/`: `main.css` has the colours and shared parts, `layout.css` the header and page width, `dashboard.css` the start page.
- `frontend/src/js/components/`: one folder per component, with its script and styles together. A new style sheet also needs a line in `index.html`.
  - `modal` asks for confirmation, `drawer` holds short forms, `wizard` divides long forms into steps, `toast` shows short messages, `dropdown` holds extra actions.
  - `cards`, `tabs`, `timeline`, `charts`, `navigation` and `upload` (drag and drop, progress).
  - `animations` has all movement (`animations.css`), counting numbers and the house.
  - Parts without styles of their own, such as `form.js` and `icons.js`, are directly in `components/`.
- Every section has its own colour, set by a `tone-` class. Inside it, `var(--tone)` is that colour.
- Headings use Bricolage Grotesque (Open Font License), served by the app itself.
- The house on the start page and the login page follows the time of day in the time zone from the settings.
- On wide screens the menu is at the side. On phones the first four pages are at the bottom and the rest are behind **Menu**.
- Pages are animated when they are opened, not after saving, and for at most a second. Only the clouds and trees keep moving, slowly.
- People who ask their device for less motion see no movement at all.
