import { call, post } from '../core/api.js';

const BASE = '/gallery';
const query = (values) => {
  const used = Object.entries(values).filter(([, value]) => value !== '' && value != null);
  return used.length ? `?${new URLSearchParams(used)}` : '';
};

export const listMedia = (filter) => call(`${BASE}${query(filter)}`);
export const getMedia = async (id) => (await call(`${BASE}/${id}`)).media;
export const updateMedia = (id, input) => call(`${BASE}/${id}`, { method: 'PUT', body: input });
export const uploadMedia = (file, options) =>
  call(`${BASE}${query(options)}`, { method: 'POST', file, fileName: file.name });
export const setPoster = (id, file) => call(`${BASE}/${id}/poster`, { method: 'PUT', file });
export const setFavourite = (id, on) =>
  call(`${BASE}/${id}/favourite`, { method: on ? 'PUT' : 'DELETE' });
export const trashMedia = (id) => post(`${BASE}/${id}/trash`);
export const restoreMedia = (id) => post(`${BASE}/${id}/restore`);
export const deleteMedia = (id) => call(`${BASE}/${id}`, { method: 'DELETE' });

/** `kind`: thumbnail, preview or original. */
export const mediaUrl = (id, kind) => `/api/gallery/${id}/${kind}`;

export const listAlbums = async () => (await call(`${BASE}/albums`)).albums;
export const getAlbum = async (id) => (await call(`${BASE}/albums/${id}`)).album;
export const createAlbum = async (input) => (await post(`${BASE}/albums`, input)).id;
export const updateAlbum = (id, input) =>
  call(`${BASE}/albums/${id}`, { method: 'PUT', body: input });
export const deleteAlbum = (id) => call(`${BASE}/albums/${id}`, { method: 'DELETE' });
export const addToAlbum = (id, mediaIds) => post(`${BASE}/albums/${id}/media`, { mediaIds });
export const removeFromAlbum = (id, mediaId) =>
  call(`${BASE}/albums/${id}/media/${mediaId}`, { method: 'DELETE' });
