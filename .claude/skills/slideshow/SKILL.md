---
name: slideshow
description: Change or debug the Family Vault slideshow. Use when slides do not advance, look wrong on a phone, or another page needs one.
---

# Slideshow

`openSlideshow(photos)` in `apps/frontend/src/js/components/gallery/slideshow.js` takes gallery items and shows their previews in a full-screen dialog, five seconds each. The gallery passes only the photos loaded so far, without videos.

Closing, or going to another page, stops the timer and removes the dialog. Test: `npm run test:e2e -- gallery`.
