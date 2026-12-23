---
name: milestones
description: Change or debug children's milestones and their photos in Family Vault. Use when a milestone photo is missing or cannot be chosen, or when adding a kind of milestone.
---

# Milestones

The kind `milestones` in `RECORD_TYPES`. The form offers photos in which the child is marked in the gallery.

- Photos keep their own privacy. `ChildrenService.hideMedia` removes the ID for people who cannot see the photo, and `keepHiddenMedia` stops them from removing it when they save.
- Deleting the photo keeps the milestone.
- A new kind needs the list in the schemas, `MILESTONE_KINDS` in the page, and a patch for the check constraint.
