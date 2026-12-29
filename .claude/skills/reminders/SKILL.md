---
name: reminders
description: Change or debug reminders in Family Vault, including the bell at the top right, hiding, how early they appear, and reminder emails. Use when a reminder is missing or comes too early, the number is wrong, or an email was not sent.
---

# Reminders

Code: `apps/backend/src/modules/reminders/`, `jobs/reminder.job.ts`, `apps/frontend/src/pages/reminders.page.js`, `components/reminder-bell/`. Rules: `docs/modules/reminders.md`. API: `docs/api/reminders.md`.

- Worked out on every request from the calendar and `DatesService` (skill `calendar`), with the permissions of the person. Nothing is stored except choices and hidden items.
- `item` is a hash of what it is about and its date. Changing what goes into it brings all hidden reminders back.
- Emails leave the server: only numbers per section, never names, titles or dates.
- `claimEmail()` runs before sending, so two servers do not send twice; `releaseEmail()` undoes it after a failure.
- After a change of the list call the functions of `reminders.service.js`, which also update the bell.
- No email? Check `MAIL_DRIVER`, the module "Reminders", the choice of the person, `last_emailed_on`, and that it is after 7 where the family lives. Locally `MAIL_DRIVER=outbox` writes emails into a folder.

Tests: `npm test -- reminders`.
