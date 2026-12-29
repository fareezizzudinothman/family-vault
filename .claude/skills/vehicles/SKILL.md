---
name: vehicles
description: Change or debug vehicles, road tax, service history, workshops and vehicle loans in Family Vault. Use for the Vehicles pages, when a due date, mileage or cost looks wrong, or when adding a field.
---

# Vehicles

Code: `apps/backend/src/modules/vehicles/`, `apps/frontend/src/pages/vehicles.page.js`, `components/vehicle-card/`. API: `docs/api/vehicles.md`. How dates and costs are worked out: `docs/modules/vehicles.md`.

- Maintenance, road tax and workshops use the shared code of the `family-records` skill. The record kind is also part of the activity name, which allows only small letters and `_`.
- A new column goes in a database patch, `vehicleSchema`, `COLUMNS` and `SELECT` in the repository, and a step of the form.
- Vehicles are marked as sold, never deleted.
- Someone without `insurance.view` never sees the linked policy, and saving must not remove it.
- Linked documents: see the `photo-links` skill. The loan card is in `components/loan-card/`.

Tests: `npm test -- integration/vehicles.test.ts`, `npm run test:e2e -- vehicles`.
