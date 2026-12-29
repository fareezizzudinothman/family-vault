# User management

Code: `apps/backend/src/modules/users/`, `invitations/`, `audit/`. Tables: patch `0003_user_management`.

## Families

Every account belongs to one family. All queries are limited to the family of the logged-in person. A Super Admin has no access to other families either.

## Roles

- Super Admin: everything. Can manage everyone, including other Super Admins.
- Family Admin: everything, but manages only Adult Members, Viewers and Children.
- Adult Member: sees who has an account, and adds and changes family members, but not ID numbers. Sees contacts, emergency information and medical appointments in the calendar, but not the finances unless allowed. Writes notes and manages subscriptions.
- Viewer and Child: can read family member profiles, without ID numbers. A Viewer also sees contacts. Both see the calendar, without medical appointments, and shared notes. Neither sees emergency information.

Individual exceptions can allow or deny a single permission. Nobody can give a permission they do not have, change their own account, or remove the last active Super Admin.

## Joining

`npm run user:create` makes the first account and family. Everyone else gets an invitation from the Accounts page: a link that works once, for 7 days.

## Activity log

Records logins, failed logins, and account changes. The application can add entries but not change or delete them.
