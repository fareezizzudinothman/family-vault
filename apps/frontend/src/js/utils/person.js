/** Up to two letters, for people without a photo. */
export const initials = (fullName) =>
  fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0])
    .join('')
    .toUpperCase();

/** The same person always has the same colour, everywhere in the app. */
export const tintOf = (id) => parseInt(id.slice(0, 4), 16) % 6;
