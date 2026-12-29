---
name: photo-links
description: Link gallery photos or documents to something else in Family Vault, such as an asset or a policy, while keeping private ones hidden. Use when a module needs photos or papers, or when a linked photo is missing.
---

# Linked photos and documents

- `apps/backend/src/modules/records/private-links.ts`: `PhotoLinks` and `DocumentLinks`. Give them a link table and its owner column.
- `apps/frontend/src/js/components/photo-links/`: `photoLinks()` shows the photos and a panel to choose or add some.

Rules:

- Whoever cannot see a private photo or document is not told about it, and saving their choice does not remove it. So always pass what `list()` returned to `replace()`.
- Photos in the trash are not shown.
- Photos added from the panel are visible to the whole family.

Tests: "neither reveals nor removes" in `apps/tests/integration/property.test.ts`, and the same for documents in the insurance and vehicle tests.
