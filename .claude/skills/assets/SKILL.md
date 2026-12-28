---
name: assets
description: Change or debug the asset register in Family Vault, including valuations, warranties and where things are kept. Use when an asset, its value or its warranty reminder is missing or wrong, or when building the household inventory.
---

# Assets

Valuable things with owner, place, purchase, warranty, photos and documents. Code and tests are shared with the `property` skill; the pages are at `#/property/assets/`.

- The value is the newest valuation, or else the price paid.
- A warranty appears on the start page in its last 90 days and disappears when it ends: `listDue` in `property.repository.ts`.
- Assets are archived ("No longer ours"), never deleted.
- Phase 12 (finances) can total values from `findAssets` and `findProperties`. Phase 15 (inventory) should extend this register instead of adding a second one.
