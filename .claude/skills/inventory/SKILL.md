---
name: inventory
description: Change or debug the household inventory in Family Vault, including warranties, condition, maintenance, valuations and where things are kept. Use when a thing, its value or its warranty reminder is missing or wrong, or when adding a field.
---

# Inventory

Things with owner, place, purchase, condition, warranty, photos and documents. In the code and database they are called assets.

Code: `AssetService` in `apps/backend/src/modules/property/`, `apps/frontend/src/pages/inventory.page.js`. API: `/api/assets` in `docs/api/property.md`. Rules: `docs/modules/inventory.md`.

- The module `inventory` turns it on and off, but the permissions are those of property.
- The value is the newest valuation, or else the price paid. Things without a value do not appear in the finances.
- A warranty appears in the reminders until it ends: `AssetService.summary()`.
- Things are archived ("No longer ours"), never deleted.
- Forms for maintenance and valuations are shared with properties: `components/owned-item/value-records.js`.

Tests: `npm test -- property`, `npm run test:e2e -- property`.
