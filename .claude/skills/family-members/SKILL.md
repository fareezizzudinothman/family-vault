---
name: family-members
description: Change or debug Family Vault family member profiles, including phones, addresses, emergency contacts, ID numbers and archiving. Use for the Family pages or when adding a field to a profile.
---

# Family members

Code: `apps/backend/src/modules/members/`, `apps/frontend/src/pages/members.page.js`. API: `docs/api/members.md`. Table: `family_members`.

A member is a person in the family. A user is a login. A member may be linked to one user, but does not need one.

## Rules

- Every edit sends the `version` it loaded. A `409 CHANGED_MEANWHILE` means someone else saved first. Do not work around it.
- Phones, addresses, emergency contacts and IDs are saved as whole lists. They are defined once in `LISTS` in `members.schemas.ts`.
- ID numbers need `members.identity`. Without it the field is missing from the response.
- Members are archived, never deleted.
- The activity log gets the names of changed fields, never their contents.
- Dates such as birthdays are `YYYY-MM-DD` text everywhere. Never turn them into JavaScript dates on the server.

## Add a field

SQL patch (see `database-patch`), then `memberSchema`, the three queries in `members.repository.ts`, `detailFields` and `facts` in `members.page.js`, and a test.

Tests: `npm test -- integration/members.test.ts`.
