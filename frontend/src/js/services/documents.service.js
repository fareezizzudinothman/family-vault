import { call, post } from '../core/api.js';

/** `filter` may hold empty values; they are left out. */
export function listDocuments(filter) {
  const used = Object.entries(filter).filter(([, value]) => value !== '' && value != null);
  return call(`/documents?${new URLSearchParams(used)}`);
}
export const getDocument = async (id) => (await call(`/documents/${id}`)).document;
export const uploadFile = async (file) =>
  (await call('/documents/uploads', { method: 'POST', file, fileName: file.name })).upload.id;
export const createDocument = async (input) => (await post('/documents', input)).id;
export const updateDocument = (id, input) =>
  call(`/documents/${id}`, { method: 'PUT', body: input });
export const addVersion = (id, input) => post(`/documents/${id}/versions`, input);
export const trashDocument = (id) => post(`/documents/${id}/trash`);
export const restoreDocument = (id) => post(`/documents/${id}/restore`);
export const deleteDocument = (id) => call(`/documents/${id}`, { method: 'DELETE' });

export const contentUrl = (id, number, download = false) =>
  `/api/documents/${id}/content?number=${number}${download ? '&download=true' : ''}`;
