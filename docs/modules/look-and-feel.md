# Look and feel

- `frontend/src/css/main.css`: colours and shared parts. `layout.css`: header, menu and page width. `dashboard.css`: start page and the house. `motion.css`: all movement.
- Every section has its own colour, set by a `tone-` class. Inside it, `var(--tone)` is that colour.
- Headings use Bricolage Grotesque (Open Font License), served by the app itself.
- The house on the start page and the login page follows the time of day in the time zone from the settings.
- On wide screens the menu is at the side. On phones the first four pages are at the bottom and the rest are behind **Menu**.
- Pages are animated when they are opened, not after saving, and for at most a second. Only the clouds and trees keep moving, slowly.
- People who ask their device for less motion see no movement at all.
