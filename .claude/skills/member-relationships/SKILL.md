---
name: member-relationships
description: Change or debug parent, child, spouse and sibling links between Family Vault members. Use when a relationship is refused, is missing, or when adding relationship types.
---

# Member relationships

Code: `addRelationship` in `backend/src/modules/members/members.service.ts`, `listRelatives` and `isAncestor` in `members.repository.ts`. Table: `member_relationships`.

- Stored: `parent` (`member_id` is a parent of `related_id`) and `spouse` (once per couple, smaller ID first).
- Derived, never stored: child, sibling. Siblings share at least one parent.
- Refused: a link to oneself, a duplicate, a loop in the ancestors, a parent who is not older than the child, a spouse who is an ancestor.
- Changes lock the family, so two simultaneous changes cannot form a loop.

Tests: `npx vitest run tests/integration/members.test.ts -t relationships`.
