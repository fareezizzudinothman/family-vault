---
name: notes
description: Change or debug notes in Family Vault, including private notes, checklists, pinned notes, favourites, tags and the trash. Use when a note is missing, someone sees or cannot see one, or a tick is not saved.
---

# Notes

Code: `apps/backend/src/modules/notes/`, `apps/frontend/src/pages/notes.page.js`, `components/note-card/`. Rules: `docs/modules/notes.md`. API: `docs/api/notes.md`.

- Built on `OwnedItems` (skill `owned-item`), without records. `maySee()` keeps private notes from everyone else. `pinned()` for the start page loads on its own, so it asks `maySee()` itself; any new query must, too.
- Pinned and favourite have their own routes, so they do not change the version of the note.
- Ticks save the whole note, one after the other, because each needs the version of the one before.
- The text is plain text with marks: skill `rich-text`.

Tests: `npm test -- notes`, `npm run test:e2e -- notes`.
