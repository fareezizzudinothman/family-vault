---
name: family-tree
description: Change or debug the Family Vault family tree chart, including layout, zoom, collapsing and the date checks. Use when people are placed wrongly, missing, or a "Please check" message is wrong.
---

# Family tree

- Data: `GET /api/members/tree`, from `backend/src/modules/members/tree.ts`. It has no table of its own; it uses `member_relationships`.
- Layout: `frontend/src/js/utils/tree-layout.js`. Partners form one group in one row; children go below their parents.
- Photos: `frontend/src/js/utils/tree-photos.js` loads them after the first drawing, as data URLs.
- Drawing: `frontend/src/js/components/family-tree/family-tree.js`. Each couple's children share a line colour. Pointing at someone brightens their `bloodline()`. Page: `frontend/src/pages/tree.page.js`.

## Rules

- Layout and graph code are pure functions without browser calls, so they can be unit tested. Keep them so.
- Archived people stay in the tree only while they connect others.
- `findProblems` reports doubtful dates; it does not refuse them.
- SVG attributes hold light colours, which exports use. The stylesheet replaces them on screen. A new element needs both.

Tests: `npx vitest run tests/unit/family-tree.test.ts`, `npx playwright test tree`. Look at a screenshot after layout changes; tests cannot judge readability.
