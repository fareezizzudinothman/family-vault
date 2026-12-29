---
name: toast
description: Show short messages such as "Saved." or an error in Family Vault. Use for the result of an action, or when a message does not appear or does not go away.
---

# Toast

Code: `apps/frontend/src/js/components/toast/`.

- `toast('Saved.')` disappears after five seconds. `toastProblem(error)` stays until it is closed.
- `notice(key, text, [[label, action]])` stays until `closeNotice(key)`: for the app itself, such as a lost connection.
- Errors about a field belong in the form, not here.
- It is shown above drawers and is read out by screen readers.

In browser tests: `newestToast(page)` from `apps/tests/e2e/navigation.ts`.
