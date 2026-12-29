---
name: page-header
description: Add or change the title and actions at the top of Family Vault pages, or the list of sections beside long pages. Use for every new page, or when a title, back link or page action looks wrong.
---

# Page header

Code: `apps/frontend/src/js/components/page-header/`.

- `pageHeader({ back: [address, label], title, lead, media, chips, actions, primary })` is the first thing on every page. The first link in `actions` is shown as the main one, unless `primary` is false.
- `withSections(cards)` puts a list that leads to each card beside a long page, such as Settings.
