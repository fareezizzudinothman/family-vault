---
name: guide
description: Write or change the help behind the Guide button at the top right of Family Vault. Use whenever a page, button or field is added, renamed or removed, or when a guide is missing or wrong.
---

# Guide

Texts: `apps/frontend/src/js/core/guides.js`. Button and panel: `apps/frontend/src/js/components/guide/`.

- One guide per page, found by its address, with `:id` for ids. A new page needs one.
- Use `steps()` for something done in order and `text()` for the rest. Explain what to do and what happens, in plain words. Two sentences are usually enough.
- Put names of buttons and fields in double quotes, exactly as on the page. They appear bold.
- Give a topic the permission it needs, so nobody reads about buttons they do not have.
- When behaviour changes, change the guide in the same commit.
