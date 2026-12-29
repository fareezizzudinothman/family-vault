---
name: modal
description: Ask for confirmation or show a small window in Family Vault. Use before anything that is hard to undo, or when a confirmation window looks or behaves wrongly.
---

# Modal

Code: `apps/frontend/src/js/components/modal/`.

- `await confirmAction(question, label, title?)` gives true or false. `label` names the action, such as "Delete". Cancel comes first and has the focus.
- `openModal({ title, content, actions })` is for other questions. Escape answers nothing.
- ESLint refuses `window.confirm` and `window.alert`. Use this, or `toast` for messages.
- It lives inside `#main`, so leaving the page or being logged out removes it.

In browser tests: `await answer(page, 'Delete')` from `apps/tests/e2e/navigation.ts`.
