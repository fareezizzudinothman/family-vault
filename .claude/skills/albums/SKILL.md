---
name: albums
description: Change or debug Family Vault photo albums, including private albums, covers and adding or removing photos. Use when an album is missing, its count looks wrong, or photos cannot be added.
---

# Albums

An item can be in many albums. Queries are at the end of `gallery.repository.ts`.

- Counts and covers cover only what the viewer can see, so two people can see different numbers.
- An album does not change who can see the photos in it.
- Only the creator can change an album's visibility.
- Deleting an album keeps its photos and videos.
