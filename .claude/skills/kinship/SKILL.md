---
name: kinship
description: Change or debug how Family Vault names relatives, such as "Grandmother" or "Second cousin". Use when a family tree label is wrong or a new language or term is needed.
---

# Kinship names

Code: `kinship` and `bloodName` in `frontend/src/js/utils/tree-graph.js`.

- A name comes from the steps up to the closest common ancestor and down to the relative. Two up and one down is an uncle or aunt.
- Order of preference: blood relative, own spouse, relative's spouse, spouse's relative.
- Without a gender, neutral words are used.
- Half and step relatives are not told apart, because the data does not record them.

Tests: `npx vitest run tests/unit/family-tree.test.ts -t kinship`.
