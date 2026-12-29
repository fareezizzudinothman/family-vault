import type pg from 'pg';
import type { DocumentDetails, ListFilter } from './documents.schemas.js';

type Db = pg.Pool | pg.PoolClient;

/** Who is asking. Every query uses it, so nobody can find what they may not see. */
export interface Viewer {
  familyId: string;
  userId: string;
  /** Sensitive categories this person has no permission for. */
  hiddenCategories: string[];
}

export interface DocumentRow {
  id: string;
  title: string;
  category: string;
  description: string | null;
  issuedOn: string | null;
  expiresOn: string | null;
  visibility: 'family' | 'private';
  version: number;
  currentVersion: number;
  trashed: boolean;
  createdAt: Date;
  createdByName: string;
  /** Added by the person who is asking. */
  own: boolean;
  originalName: string;
  mimeType: string;
  size: number;
  tags: string[];
  members: { id: string; name: string }[];
}

export interface VersionRow {
  number: number;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedByName: string;
  createdAt: Date;
}

export interface Upload {
  id: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  extension: string;
  size: number;
  sha256: Buffer;
}

/** Uses parameters $1 to $3. Keep them first in every query with this condition. */
const VISIBLE = `d.family_id = $1 AND (d.created_by = $2
  OR (d.visibility = 'family' AND d.category <> ALL($3::text[])))`;
const viewerValues = (viewer: Viewer) => [viewer.familyId, viewer.userId, viewer.hiddenCategories];

const SELECT = `
  SELECT d.id, d.title, d.category, d.description, d.issued_on AS "issuedOn",
         d.expires_on AS "expiresOn", d.visibility, d.version,
         d.current_version AS "currentVersion", d.trashed_at IS NOT NULL AS trashed,
         d.created_at AS "createdAt", u.display_name AS "createdByName", d.created_by = $2 AS own,
         v.original_name AS "originalName", v.mime_type AS "mimeType", v.size_bytes::float8 AS size,
         ARRAY(SELECT t.tag FROM document_tags t WHERE t.document_id = d.id ORDER BY t.tag) AS tags,
         (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.full_name)
                                    ORDER BY m.full_name), '[]')
            FROM document_members dm JOIN family_members m ON m.id = dm.member_id
           WHERE dm.document_id = d.id) AS members
    FROM documents d
    JOIN users u ON u.id = d.created_by
    JOIN document_versions v ON v.document_id = d.id AND v.number = d.current_version`;

const ORDER = {
  newest: 'd.created_at DESC, d.id',
  title: 'lower(d.title), d.id',
  expiry: 'd.expires_on NULLS LAST, d.id',
};

export async function listDocuments(
  db: Db,
  viewer: Viewer,
  /** `until`: only documents that expire on or before this date. */
  filter: Omit<ListFilter, 'expiring'> & { until: string | null },
  pageSize: number,
): Promise<{ documents: DocumentRow[]; total: number }> {
  const where = `
    WHERE ${VISIBLE} AND (d.trashed_at IS NOT NULL) = $4
      AND ($5::text IS NULL OR d.category = $5)
      AND ($6::text IS NULL OR EXISTS (
        SELECT 1 FROM document_tags t WHERE t.document_id = d.id AND t.tag = $6))
      AND ($7::uuid IS NULL OR EXISTS (
        SELECT 1 FROM document_members dm WHERE dm.document_id = d.id AND dm.member_id = $7))
      AND ($8::date IS NULL OR d.expires_on <= $8::date)
      AND ($9::text IS NULL OR d.title ILIKE $9 OR d.description ILIKE $9
        OR EXISTS (SELECT 1 FROM document_versions f
                    WHERE f.document_id = d.id AND f.number = d.current_version
                      AND f.original_name ILIKE $9)
        OR EXISTS (SELECT 1 FROM document_tags t WHERE t.document_id = d.id AND t.tag ILIKE $9)
        OR EXISTS (SELECT 1 FROM document_members dm JOIN family_members m ON m.id = dm.member_id
                    WHERE dm.document_id = d.id AND m.full_name ILIKE $9))`;
  const values = [
    ...viewerValues(viewer),
    filter.trashed,
    filter.category ?? null,
    filter.tag ?? null,
    filter.member ?? null,
    filter.until,
    // The user's own % and _ are ordinary characters, not wildcards.
    filter.search ? `%${filter.search.replace(/[\\%_]/g, '\\$&')}%` : null,
  ];
  const [documents, count] = await Promise.all([
    db.query<DocumentRow>(
      `${SELECT} ${where} ORDER BY ${ORDER[filter.sort]} LIMIT $10 OFFSET $11`,
      [...values, pageSize, (filter.page - 1) * pageSize],
    ),
    db.query<{ total: number }>(`SELECT count(*)::int AS total FROM documents d ${where}`, values),
  ]);
  return { documents: documents.rows, total: count.rows[0]!.total };
}

export async function findDocument(
  db: Db,
  viewer: Viewer,
  id: string,
): Promise<DocumentRow | undefined> {
  const { rows } = await db.query<DocumentRow>(`${SELECT} WHERE ${VISIBLE} AND d.id = $4`, [
    ...viewerValues(viewer),
    id,
  ]);
  return rows[0];
}

/** Waits for other changes to this document, so version numbers and edits cannot collide. */
export async function lockDocument(db: pg.PoolClient, id: string): Promise<void> {
  await db.query('SELECT 1 FROM documents WHERE id = $1 FOR UPDATE', [id]);
}

/** Tags in use on documents this person can see, most used first. */
export async function listTags(db: Db, viewer: Viewer): Promise<string[]> {
  const { rows } = await db.query<{ tag: string }>(
    `SELECT t.tag FROM document_tags t JOIN documents d ON d.id = t.document_id
      WHERE ${VISIBLE} AND d.trashed_at IS NULL
      GROUP BY t.tag ORDER BY count(*) DESC, t.tag LIMIT 100`,
    viewerValues(viewer),
  );
  return rows.map((row) => row.tag);
}

const detailValues = (d: DocumentDetails) => [
  d.title,
  d.category,
  d.description,
  d.issuedOn,
  d.expiresOn,
  d.visibility,
];

export async function insertDocument(
  db: pg.PoolClient,
  viewer: Viewer,
  details: DocumentDetails,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO documents (title, category, description, issued_on, expires_on, visibility,
                            family_id, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [...detailValues(details), viewer.familyId, viewer.userId],
  );
  const id = rows[0]!.id;
  await insertLinks(db, viewer.familyId, id, details);
  return id;
}

/** False if someone else changed the document since `version` was loaded. */
export async function updateDocument(
  db: pg.PoolClient,
  familyId: string,
  id: string,
  version: number,
  details: DocumentDetails,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE documents SET title = $1, category = $2, description = $3, issued_on = $4,
            expires_on = $5, visibility = $6, version = version + 1
      WHERE id = $7 AND version = $8`,
    [...detailValues(details), id, version],
  );
  if (rowCount !== 1) return false;
  await db.query('DELETE FROM document_tags WHERE document_id = $1', [id]);
  await db.query('DELETE FROM document_members WHERE document_id = $1', [id]);
  await insertLinks(db, familyId, id, details);
  return true;
}

async function insertLinks(
  db: pg.PoolClient,
  familyId: string,
  id: string,
  { tags, memberIds }: DocumentDetails,
): Promise<void> {
  await db.query('INSERT INTO document_tags (document_id, tag) SELECT $1, unnest($2::text[])', [
    id,
    tags,
  ]);
  await db.query(
    `INSERT INTO document_members (document_id, family_id, member_id)
     SELECT $1, $2, unnest($3::uuid[])`,
    [id, familyId, memberIds],
  );
}

export async function setTrashed(db: Db, id: string, trashed: boolean): Promise<void> {
  await db.query(
    `UPDATE documents SET trashed_at = CASE WHEN $2 THEN now() END, version = version + 1
      WHERE id = $1`,
    [id, trashed],
  );
}

/** Deletes the records for good and returns the keys of the files to remove. */
export async function deleteDocument(db: pg.PoolClient, id: string): Promise<string[]> {
  const { rows } = await db.query<{ key: string }>(
    'SELECT storage_key AS key FROM document_versions WHERE document_id = $1',
    [id],
  );
  await db.query('DELETE FROM documents WHERE id = $1', [id]);
  return rows.map((row) => row.key);
}

// Versions

export async function insertVersion(
  db: pg.PoolClient,
  viewer: Viewer,
  documentId: string,
  number: number,
  storageKey: string,
  upload: Upload,
): Promise<void> {
  await db.query(
    `INSERT INTO document_versions (family_id, document_id, number, storage_key, original_name,
                                    mime_type, size_bytes, sha256, uploaded_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      viewer.familyId,
      documentId,
      number,
      storageKey,
      upload.originalName,
      upload.mimeType,
      upload.size,
      upload.sha256,
      viewer.userId,
    ],
  );
  await db.query(
    'UPDATE documents SET current_version = $2, version = version + 1 WHERE id = $1 AND $2 > 1',
    [documentId, number],
  );
}

export async function listVersions(db: Db, documentId: string): Promise<VersionRow[]> {
  const { rows } = await db.query<VersionRow>(
    `SELECT v.number, v.original_name AS "originalName", v.mime_type AS "mimeType",
            v.size_bytes::float8 AS size, u.display_name AS "uploadedByName",
            v.created_at AS "createdAt"
       FROM document_versions v JOIN users u ON u.id = v.uploaded_by
      WHERE v.document_id = $1 ORDER BY v.number DESC`,
    [documentId],
  );
  return rows;
}

export async function findVersionFile(
  db: Db,
  documentId: string,
  number: number,
): Promise<{ storageKey: string; originalName: string; mimeType: string } | undefined> {
  const { rows } = await db.query<{ storageKey: string; originalName: string; mimeType: string }>(
    `SELECT storage_key AS "storageKey", original_name AS "originalName", mime_type AS "mimeType"
       FROM document_versions WHERE document_id = $1 AND number = $2`,
    [documentId, number],
  );
  return rows[0];
}

/** Another visible document with exactly the same file. Hidden ones are not mentioned. */
export async function findDuplicate(
  db: Db,
  viewer: Viewer,
  sha256: Buffer,
): Promise<{ id: string; title: string; trashed: boolean } | undefined> {
  const { rows } = await db.query<{ id: string; title: string; trashed: boolean }>(
    `SELECT d.id, d.title, d.trashed_at IS NOT NULL AS trashed
       FROM document_versions v JOIN documents d ON d.id = v.document_id
      WHERE ${VISIBLE} AND v.sha256 = $4 ORDER BY d.trashed_at NULLS FIRST LIMIT 1`,
    [...viewerValues(viewer), sha256],
  );
  return rows[0];
}

export async function sumStorage(db: Db, familyId: string): Promise<number> {
  const { rows } = await db.query<{ bytes: number }>(
    `SELECT coalesce(sum(size_bytes), 0)::float8 AS bytes FROM document_versions
      WHERE family_id = $1`,
    [familyId],
  );
  return rows[0]!.bytes;
}

// Uploads that are not saved as a document yet

export async function countUploads(db: Db, userId: string): Promise<number> {
  const { rows } = await db.query<{ count: number }>(
    'SELECT count(*)::int AS count FROM uploads WHERE user_id = $1',
    [userId],
  );
  return rows[0]!.count;
}

export async function insertUpload(
  db: Db,
  viewer: Viewer,
  upload: Omit<Upload, 'id'>,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO uploads (family_id, user_id, storage_key, original_name, mime_type, extension,
                          size_bytes, sha256)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [
      viewer.familyId,
      viewer.userId,
      upload.storageKey,
      upload.originalName,
      upload.mimeType,
      upload.extension,
      upload.size,
      upload.sha256,
    ],
  );
  return rows[0]!.id;
}

const UPLOAD = `id, storage_key AS "storageKey", original_name AS "originalName",
  mime_type AS "mimeType", extension, size_bytes::float8 AS size, sha256`;

export async function findUpload(db: Db, viewer: Viewer, id: string): Promise<Upload | undefined> {
  const { rows } = await db.query<Upload>(
    `SELECT ${UPLOAD} FROM uploads WHERE id = $1 AND user_id = $2`,
    [id, viewer.userId],
  );
  return rows[0];
}

/** Atomic: an upload can be used only once. */
export async function takeUpload(db: Db, id: string): Promise<boolean> {
  return (await db.query('DELETE FROM uploads WHERE id = $1', [id])).rowCount === 1;
}

/** Removes uploads older than a day and returns the keys of their files. */
export async function deleteStaleUploads(db: Db): Promise<string[]> {
  const { rows } = await db.query<{ key: string }>(
    "DELETE FROM uploads WHERE created_at < now() - interval '1 day' RETURNING storage_key AS key",
  );
  return rows.map((row) => row.key);
}

/** Which of these documents this person can see, without those in the trash. */
export async function visibleDocuments(
  db: Db,
  viewer: Viewer,
  ids: string[],
): Promise<{ id: string; title: string }[]> {
  const { rows } = await db.query<{ id: string; title: string }>(
    `SELECT d.id, d.title FROM documents d
      WHERE ${VISIBLE} AND d.trashed_at IS NULL AND d.id = ANY($4::uuid[]) ORDER BY d.title`,
    [...viewerValues(viewer), ids],
  );
  return rows;
}
