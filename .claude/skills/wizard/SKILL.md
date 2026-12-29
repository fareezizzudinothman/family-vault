---
name: wizard
description: Divide a long Family Vault form into steps. Use when adding a form with many fields, or when a step cannot be left, is skipped, or hides an error.
---

# Wizard

Code: `apps/frontend/src/js/components/wizard/`. `wizard(form, steps)` divides a form made by `form()`. Saving stays the same.

- `steps`: `[{ title, fields, choices }]`. `choices` are legends of `addPeopleChoice` groups. Every field must be in a step.
- Enter goes to the next step. Saving is only possible in the last one.
- A field refused by the server opens its step, through the `field-error` event of `form()`.
- Use it for adding. For changing, one page with all fields is quicker.

Used for a new insurance policy. Tests: `npm run test:e2e -- insurance`.
