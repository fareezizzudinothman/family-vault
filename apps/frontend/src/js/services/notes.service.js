import { call } from '../core/api.js';
import { itemService } from './items.service.js';

export const notes = itemService('/notes');
/** Pinned for everyone who sees the note, favourite only for this person. */
export const setPinned = (id, pinned) =>
  call(`/notes/${id}/pinned`, { method: 'PUT', body: { pinned } });
export const setFavourite = (id, favourite) =>
  call(`/notes/${id}/favourite`, { method: 'PUT', body: { favourite } });
/** For good, and only from the trash. */
export const deleteNote = (id) => call(`/notes/${id}`, { method: 'DELETE' });
