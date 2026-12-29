---
name: member-timeline
description: Change or debug the timeline on a Family Vault member profile. Use when adding events that should appear on it.
---

# Member timeline

Code: `buildTimeline` in `apps/backend/src/modules/members/members.service.ts`. Table: `member_events`.

- Saved events have an ID and can be removed.
- Derived entries (born, child born, passed away) have `id: null` and follow from other data. Do not store them.
- A new module that should appear here adds its entries in `buildTimeline`.

Tests: `npm test -- integration/members.test.ts -t timeline`.
