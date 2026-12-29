---
name: growth-chart
description: Change or debug growth measurements and line charts in Family Vault. Use when a chart is missing or looks wrong, ages are miscalculated, or another page needs a line chart.
---

# Growth chart

`lineChart({ title, points, xTitle, inMonths })` in `apps/frontend/src/js/components/charts/line-chart.js` draws one line as SVG. Touching, hovering or the arrow keys show each value. List the values on the page too, for people who cannot see the chart.

- One chart per measurement, because the units differ. Never two scales in one chart.
- It appears from two points on. Birth measurements are the first point. Without a date of birth there is no chart.
- Axis in months until the age of two, then in years.
- Ages: `apps/frontend/src/js/utils/age.js`.

Tests: `npm test -- unit/age.test.ts`.
