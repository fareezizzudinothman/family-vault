---
name: searchable-select
description: Change or reuse the field in Family Vault that finds an option by typing. Use when a long list is hard to choose from, or when a chosen option is not saved.
---

# Searchable select

`makeSearchable(select)` in `apps/frontend/src/js/components/searchable-select/`. `form()` uses it by itself for lists with 13 options or more.

- The select stays in the form, hidden, and holds the value. Read and set the value there; `change` fires on it.
- Setting `select.value` from code does not change the visible text.
- Typed text that was not chosen is dropped. Arrow keys, Enter and Escape work.

Test: `npm run test:e2e -- settings`.
