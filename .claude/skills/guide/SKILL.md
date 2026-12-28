---
name: guide
description: Write or change the help behind the Guide button at the top right of Family Vault. Use whenever a page, button or field is added, renamed or removed, or when a guide is missing or wrong.
---

# Guide

Texts: `frontend/src/js/core/guides.js`. Button and panel: `frontend/src/js/components/guide/`.

- One guide per page, found by its address, with `:id` for ids. A new page needs one: the unit test fails without it.
- Use `steps()` for something done in order and `text()` for the rest. Explain what to do and what happens, in plain words. Two sentences are usually enough.
- Put names of buttons and fields in double quotes, exactly as on the page. They appear bold, and the test checks that they exist.
- Give a topic the permission it needs, so nobody reads about buttons they do not have.
- When behaviour changes, change the guide in the same commit. The test finds renamed buttons, but not wrong explanations.

Tests: `npx vitest run tests/unit/guides.test.ts`, `npx playwright test guide`.
