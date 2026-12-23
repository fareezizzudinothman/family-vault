---
name: child-health
description: Change or debug children's vaccinations, allergies, medicines, medical records and doctors in Family Vault. Use when health records are missing, visible to the wrong person, or a due vaccination is not shown.
---

# Child health

Five kinds in `RECORD_TYPES`, all with the permission `children.medical`. Without it, `GET /api/children/:id` leaves them out and the Health tab is hidden.

- A vaccination without `givenOn` is still due. The start page shows those due within 90 days, and overdue ones, through `listDue`.
- Never add advice, diagnoses or judgements about values. The app only keeps records.

See the skill `children` for adding fields.
