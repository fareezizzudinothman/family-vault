---
name: contacts
description: Change or debug the contacts directory in Family Vault, including favourites, WhatsApp links and contacts taken from insurance, vehicles and children. Use when a contact is missing, shown twice or in the wrong group, or when adding a kind or field.
---

# Contacts

Code: `apps/backend/src/modules/contacts/`, `apps/frontend/src/pages/contacts.page.js`, `components/contact-list/`. Rules: `docs/modules/contacts.md`. API: `docs/api/contacts.md`.

- Built on `OwnedItems` (skill `owned-item`), without records.
- Contacts from other pages: queries `FOUND` in `contacts.repository.ts`, with the permissions they need in `SOURCES` of `contacts.service.ts`. A new source also needs its address in `SOURCES` of the page. They are never copied into the table.
- A new kind goes in a patch (check of `contacts.kind`), the schema, `CONTACT_KINDS` twice, and in `GROUPS` of the page, or it is not shown.
- `contactList()` draws people to call anywhere. Phone numbers come from people: build addresses only with `callAddress()` and `chatAddress()`.

Tests: `npm test -- contacts`, `npm run test:e2e -- contacts`.
