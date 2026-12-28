---
name: page-header
description: Add or change the coloured sign at the top of Family Vault pages, or the route beside long pages. Use for every new page, or when a title, back link or page action looks wrong.
---

# Page header

Code: `frontend/src/js/components/page-header/`.

- `pageHeader({ back: [address, label], title, lead, media, chips, actions, aside })` is the first thing on every page. The first link in `actions` is shown as the main one.
- Colour and symbol come from the section in `NAV` (`main.js`), so a page does not choose them.
- `withStops(cards)` puts a route with one stop per card beside a long page, such as Settings.
