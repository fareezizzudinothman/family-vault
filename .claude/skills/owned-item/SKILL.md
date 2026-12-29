---
name: owned-item
description: Build pages for things with records, documents and a list of former ones in Family Vault, such as properties, assets, savings and loans. Use when a new module needs the same add, edit, archive and record functions.
---

# Things with records and documents

Shared by property, assets, savings, loans, commitments, contacts, emergency information and calendar events.

- `apps/backend/src/modules/records/owned-items.ts`: extend `OwnedItems` and give it a table, columns, records and conflicts. Tables are named `<singular>_documents`, and `<singular>_photos` with `hasPhotos`.
- `apps/backend/src/modules/records/owned-items.routes.ts`: `ownedItemRoutes(items, schema, { view, manage })`.
- `apps/frontend/src/js/services/items.service.js`: `itemService(address)`.
- `apps/frontend/src/js/components/owned-item/owned-item.js`: `editPage()` for the form in steps, `itemParts()` for the buttons, records, photos and documents of a page, and fields such as `amount()` and `day()`.

Tests: `npm test -- property finances`.
