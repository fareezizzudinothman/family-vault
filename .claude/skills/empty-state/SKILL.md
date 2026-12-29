---
name: empty-state
description: Show what belongs in an empty list or page of Family Vault and how to start. Use for every new list, or when an empty page looks broken.
---

# Empty state

`emptyState({ icon, title, text, action })` in `apps/frontend/src/js/components/empty-state/`. `action` is `[address, label]`.

- Say something different when a search found nothing than when nothing was added yet.
- Leave out `action` when the page header already has the same button.
