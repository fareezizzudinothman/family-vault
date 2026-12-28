---
name: demo-data
description: Add or remove the made-up demo family in the local Family Vault. Use when the owner wants something to look at or try, or when a new module needs sample data.
---

# Demo data

- `npm run demo:add` creates the family "Keluarga Demo" with the account demo@example.com and prints a random password once. The app must be running.
- `npm run demo:remove` deletes that family and its files, and nothing of other families. To get a new password, remove and add again.

Code: `databases/seeds/demo.ts`, pictures in `demo-pictures.ts`. It works only with a local database and a local app.

- Data goes in through the API, so it obeys the same rules as real use. Add samples there for every new module.
- Everything must be clearly made up: numbers start with `DEMO-`, addresses end in example.com, portraits are outlines. Pictures are drawn to look calm, not like cartoons.
- New tables need no change for removal if they have a `family_id`. New columns with stored files must be added to the file query in `remove()`.
- Never write a password in the code.
