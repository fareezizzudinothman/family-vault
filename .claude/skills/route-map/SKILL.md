---
name: route-map
description: Change or debug the route map on the Family Vault start page. Use when a new module needs a stop, or when lines, trains or labels are wrong.
---

# Route map

Code: `frontend/src/js/components/route-map/`. `routeMap(stops)` with `stops`: `[{ href, label, detail, tone, icon }]`, built in `dashboard.page.js`.

- Lines leave the bundle by turns above and below, outermost first, so they never cross. Phones get an upright map.
- A new module needs a colour (`tone-`), an icon and an entry in `dashboard.page.js`. Check the picture with seven or more stops.
- Trains only drive when the device allows movement.

Tests: `npx playwright test insurance`.
