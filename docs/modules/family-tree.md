# Family tree

Shows everyone from the Family page, using the parent, child and spouse links on their profiles. There is nothing separate to maintain.

- **Related to:** choose a person to see how everyone is related to them. It starts with the person linked to your login, if there is one.
- **Photos:** each box shows the person's profile photo, or coloured initials without one. Saved images and PDFs include them.
- **Collapse:** the round button on a box hides or shows that person's descendants.
- **Zoom:** use the buttons, or Ctrl and the mouse wheel. Scroll or swipe to move around.
- **Save:** as a PNG image or a one-page A4 PDF. Hidden branches are left out.
- **Please check:** lists doubtful data, such as a parent younger than 12 or a child with more than two parents.
- Archived people stay visible, but faded, while they connect others.

Code: `apps/backend/src/modules/members/tree.ts` and `apps/frontend/src/js/utils/tree-*.js`.
