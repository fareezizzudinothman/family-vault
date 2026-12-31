---
name: invite-member
description: Change or debug Family Vault invitations. Use when an invitation link does not work, was not received, or when changing how people join a family.
---

# Invite a member

Code: `apps/backend/src/modules/invitations/`, `apps/frontend/src/pages/invite.page.js`.

- Links work once, for 7 days. Inviting the same email again replaces the old link.
- The link is shown to the inviter once, so it can be shared without email.
- A link stops working if it was withdrawn, or the inviter was deactivated or can no longer give that role.
- The invited person chooses a username and password. A taken username leaves the link usable.
- An email address can have only one account in the whole installation.
