# Family members

Code: `apps/backend/src/modules/members/`. Tables: patch `0004_family_members`.

A family member is a person, with or without a login. A login account can be linked to one member.

- **Editing at the same time:** each profile has a version. The second person to save is told to reload instead of overwriting the first.
- **Duplicates:** the same name and date of birth cannot be added twice.
- **Archiving:** hides a person without deleting anything.
- **Relationships:** you add parents, children and spouses. Siblings follow from shared parents. Impossible links, such as being your own ancestor, are refused.
- **Timeline:** events you add, plus birth, children's births and death from the profiles.
- **Photos:** saved as a 512 x 512 copy without hidden data such as location.
- **ID numbers:** visible only with the "See and change ID and passport numbers" permission. Family Admins have it; Adult Members do not unless you allow it.
