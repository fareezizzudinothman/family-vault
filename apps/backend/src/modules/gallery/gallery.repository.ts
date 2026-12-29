import type pg from 'pg';
import type { AlbumInput, MediaFilter, MediaInput } from './gallery.schemas.js';

type Db = pg.Pool | pg.PoolClient;

/** Who is asking. Every query that finds something uses it. */
export interface Viewer {
  familyId: string;
  userId: string;
}

export interface MediaRow {
  id: string;
  kind: 'photo' | 'video';
  mimeType: string;
  caption: string | null;
  takenAt: string;
  visibility: 'family' | 'private';
  favourite: boolean;
  hasThumbnail: boolean;
  own: boolean;
  trashed: boolean;
}
export interface MediaDetails extends MediaRow {
  description: string | null;
  category: string | null;
  originalName: string;
  size: number;
  width: number | null;
  height: number | null;
  version: number;
  createdAt: Date;
  createdByName: string;
  tags: string[];
  members: { id: string; name: string }[];
  albums: { id: string; title: string }[];
}
export interface AlbumRow {
  id: string;
  title: string;
  description: string | null;
  visibility: 'family' | 'private';
  version: number;
  own: boolean;
  count: number;
  coverId: string | null;
}
export interface MediaFiles {
  storageKey: string;
  previewKey: string | null;
  thumbnailKey: string | null;
}
export interface NewMedia extends MediaFiles {
  kind: 'photo' | 'video';
  originalName: string;
  mimeType: string;
  size: number;
  sha256: Buffer;
  width: number | null;
  height: number | null;
  takenAt: string;
  visibility: 'family' | 'private';
}

/** Both use parameters $1 and $2. Keep those first in every query with this condition. */
const visible = (table: 'm' | 'a') =>
  `${table}.family_id = $1 AND (${table}.created_by = $2 OR ${table}.visibility = 'family')`;
const VISIBLE_MEDIA = visible('m');
const VISIBLE_ALBUM = visible('a');
const viewerValues = (viewer: Viewer) => [viewer.familyId, viewer.userId];

const BRIEF = `
  m.id, m.kind, m.mime_type AS "mimeType", m.caption,
  to_char(m.taken_at, 'YYYY-MM-DD"T"HH24:MI:SS') AS "takenAt", m.visibility,
  EXISTS (SELECT 1 FROM media_favourites f WHERE f.media_id = m.id AND f.user_id = $2) AS favourite,
  m.thumbnail_key IS NOT NULL AS "hasThumbnail", m.created_by = $2 AS own,
  m.trashed_at IS NOT NULL AS trashed`;

export async function listMedia(
  db: Db,
  viewer: Viewer,
  filter: MediaFilter,
  pageSize: number,
): Promise<{ media: MediaRow[]; total: number }> {
  const where = `
    WHERE ${VISIBLE_MEDIA} AND (m.trashed_at IS NOT NULL) = $3
      AND ($4::text IS NULL OR m.kind = $4)
      AND ($5::text IS NULL OR m.category = $5)
      AND ($6::text IS NULL OR EXISTS (
        SELECT 1 FROM media_tags t WHERE t.media_id = m.id AND t.tag = $6))
      AND ($7::uuid IS NULL OR EXISTS (
        SELECT 1 FROM media_members mm WHERE mm.media_id = m.id AND mm.member_id = $7))
      AND ($8::uuid IS NULL OR EXISTS (
        SELECT 1 FROM album_media am JOIN albums a ON a.id = am.album_id
         WHERE am.media_id = m.id AND am.album_id = $8 AND ${VISIBLE_ALBUM}))
      AND (NOT $9 OR EXISTS (
        SELECT 1 FROM media_favourites f WHERE f.media_id = m.id AND f.user_id = $2))
      AND ($10::text IS NULL OR m.caption ILIKE $10 OR m.description ILIKE $10
        OR m.original_name ILIKE $10
        OR EXISTS (SELECT 1 FROM media_tags t WHERE t.media_id = m.id AND t.tag ILIKE $10)
        OR EXISTS (SELECT 1 FROM media_members mm JOIN family_members p ON p.id = mm.member_id
                    WHERE mm.media_id = m.id AND p.full_name ILIKE $10))`;
  const values = [
    ...viewerValues(viewer),
    filter.trashed,
    filter.kind ?? null,
    filter.category ?? null,
    filter.tag ?? null,
    filter.member ?? null,
    filter.album ?? null,
    filter.favourite,
    // The user's own % and _ are ordinary characters, not wildcards.
    filter.search ? `%${filter.search.replace(/[\\%_]/g, '\\$&')}%` : null,
  ];
  const [media, count] = await Promise.all([
    db.query<MediaRow>(
      `SELECT ${BRIEF} FROM media m ${where} ORDER BY m.taken_at DESC, m.id LIMIT $11 OFFSET $12`,
      [...values, pageSize, (filter.page - 1) * pageSize],
    ),
    db.query<{ total: number }>(`SELECT count(*)::int AS total FROM media m ${where}`, values),
  ]);
  return { media: media.rows, total: count.rows[0]!.total };
}

export async function findMedia(
  db: Db,
  viewer: Viewer,
  id: string,
): Promise<MediaDetails | undefined> {
  const { rows } = await db.query<MediaDetails>(
    `SELECT ${BRIEF}, m.description, m.category, m.original_name AS "originalName",
            m.size_bytes::float8 AS size, m.width, m.height, m.version,
            m.created_at AS "createdAt", u.display_name AS "createdByName",
            ARRAY(SELECT t.tag FROM media_tags t WHERE t.media_id = m.id ORDER BY t.tag) AS tags,
            (SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name)
                                       ORDER BY p.full_name), '[]')
               FROM media_members mm JOIN family_members p ON p.id = mm.member_id
              WHERE mm.media_id = m.id) AS members,
            (SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title)
                                       ORDER BY a.title), '[]')
               FROM album_media am JOIN albums a ON a.id = am.album_id
              WHERE am.media_id = m.id AND ${VISIBLE_ALBUM}) AS albums
       FROM media m JOIN users u ON u.id = m.created_by
      WHERE ${VISIBLE_MEDIA} AND m.id = $3`,
    [...viewerValues(viewer), id],
  );
  return rows[0];
}

export async function findFiles(
  db: Db,
  viewer: Viewer,
  id: string,
): Promise<(MediaFiles & { originalName: string; mimeType: string }) | undefined> {
  const { rows } = await db.query<MediaFiles & { originalName: string; mimeType: string }>(
    `SELECT storage_key AS "storageKey", preview_key AS "previewKey",
            thumbnail_key AS "thumbnailKey", original_name AS "originalName",
            mime_type AS "mimeType"
       FROM media m WHERE ${VISIBLE_MEDIA} AND m.id = $3`,
    [...viewerValues(viewer), id],
  );
  return rows[0];
}

/** The same file, if this person may see it. Hidden ones are not mentioned. */
export async function findDuplicate(
  db: Db,
  viewer: Viewer,
  sha256: Buffer,
): Promise<{ id: string; trashed: boolean } | undefined> {
  const { rows } = await db.query<{ id: string; trashed: boolean }>(
    `SELECT m.id, m.trashed_at IS NOT NULL AS trashed FROM media m
      WHERE ${VISIBLE_MEDIA} AND m.sha256 = $3 ORDER BY m.trashed_at NULLS FIRST LIMIT 1`,
    [...viewerValues(viewer), sha256],
  );
  return rows[0];
}

export async function insertMedia(db: Db, viewer: Viewer, media: NewMedia): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO media (family_id, created_by, kind, storage_key, preview_key, thumbnail_key,
                        original_name, mime_type, size_bytes, sha256, width, height, taken_at,
                        visibility)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
    [
      ...viewerValues(viewer),
      media.kind,
      media.storageKey,
      media.previewKey,
      media.thumbnailKey,
      media.originalName,
      media.mimeType,
      media.size,
      media.sha256,
      media.width,
      media.height,
      media.takenAt,
      media.visibility,
    ],
  );
  return rows[0]!.id;
}

/** False if someone else changed it since `version` was loaded. */
export async function updateMedia(
  db: pg.PoolClient,
  familyId: string,
  id: string,
  version: number,
  input: MediaInput,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE media SET caption = $1, description = $2, category = $3, taken_at = $4,
            visibility = $5, version = version + 1
      WHERE id = $6 AND version = $7`,
    [
      input.caption,
      input.description,
      input.category,
      input.takenAt,
      input.visibility,
      id,
      version,
    ],
  );
  if (rowCount !== 1) return false;
  await db.query('DELETE FROM media_tags WHERE media_id = $1', [id]);
  await db.query('DELETE FROM media_members WHERE media_id = $1', [id]);
  await db.query('INSERT INTO media_tags (media_id, tag) SELECT $1, unnest($2::text[])', [
    id,
    input.tags,
  ]);
  await db.query(
    `INSERT INTO media_members (media_id, family_id, member_id)
     SELECT $1, $2, unnest($3::uuid[])`,
    [id, familyId, input.memberIds],
  );
  return true;
}

/** Returns the previous thumbnail's key, so its file can be removed afterwards. */
export async function setThumbnail(
  db: pg.PoolClient,
  id: string,
  key: string,
): Promise<string | null> {
  const { rows } = await db.query<{ previous: string | null }>(
    'SELECT thumbnail_key AS previous FROM media WHERE id = $1 FOR UPDATE',
    [id],
  );
  await db.query('UPDATE media SET thumbnail_key = $2 WHERE id = $1', [id, key]);
  return rows[0]?.previous ?? null;
}

export async function setTrashed(db: Db, id: string, trashed: boolean): Promise<void> {
  await db.query(
    `UPDATE media SET trashed_at = CASE WHEN $2 THEN now() END, version = version + 1
      WHERE id = $1`,
    [id, trashed],
  );
}

export async function lockMedia(db: pg.PoolClient, id: string): Promise<void> {
  await db.query('SELECT 1 FROM media WHERE id = $1 FOR UPDATE', [id]);
}

/** Deletes the record for good and returns the keys of its files. */
export async function deleteMedia(db: pg.PoolClient, id: string): Promise<string[]> {
  const { rows } = await db.query<{ keys: string[] }>(
    `DELETE FROM media WHERE id = $1
     RETURNING array_remove(ARRAY[storage_key, preview_key, thumbnail_key], NULL) AS keys`,
    [id],
  );
  return rows[0]?.keys ?? [];
}

export async function setFavourite(
  db: Db,
  userId: string,
  id: string,
  favourite: boolean,
): Promise<void> {
  await db.query(
    favourite
      ? 'INSERT INTO media_favourites (media_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING'
      : 'DELETE FROM media_favourites WHERE media_id = $1 AND user_id = $2',
    [id, userId],
  );
}

/** Tags in use on what this person can see, most used first. */
export async function listTags(db: Db, viewer: Viewer): Promise<string[]> {
  const { rows } = await db.query<{ tag: string }>(
    `SELECT t.tag FROM media_tags t JOIN media m ON m.id = t.media_id
      WHERE ${VISIBLE_MEDIA} AND m.trashed_at IS NULL
      GROUP BY t.tag ORDER BY count(*) DESC, t.tag LIMIT 100`,
    viewerValues(viewer),
  );
  return rows.map((row) => row.tag);
}

export async function countKinds(
  db: Db,
  viewer: Viewer,
): Promise<{ photos: number; videos: number }> {
  const { rows } = await db.query<{ photos: number; videos: number }>(
    `SELECT count(*) FILTER (WHERE m.kind = 'photo')::int AS photos,
            count(*) FILTER (WHERE m.kind = 'video')::int AS videos
       FROM media m WHERE ${VISIBLE_MEDIA} AND m.trashed_at IS NULL`,
    viewerValues(viewer),
  );
  return rows[0]!;
}

// Albums

/** Counts and covers include only what this person can see. */
const SELECT_ALBUM = `
  SELECT a.id, a.title, a.description, a.visibility, a.version, a.created_by = $2 AS own,
         coalesce(inside.count, 0) AS count, inside.cover AS "coverId"
    FROM albums a
    LEFT JOIN LATERAL (
      SELECT count(*)::int AS count,
             (array_agg(m.id ORDER BY m.taken_at DESC, m.id)
                FILTER (WHERE m.thumbnail_key IS NOT NULL))[1] AS cover
        FROM album_media am JOIN media m ON m.id = am.media_id
       WHERE am.album_id = a.id AND m.trashed_at IS NULL AND ${VISIBLE_MEDIA}) AS inside ON true
   WHERE ${VISIBLE_ALBUM}`;

export async function listAlbums(db: Db, viewer: Viewer): Promise<AlbumRow[]> {
  const { rows } = await db.query<AlbumRow>(
    `${SELECT_ALBUM} ORDER BY a.created_at DESC, a.id`,
    viewerValues(viewer),
  );
  return rows;
}

export async function findAlbum(db: Db, viewer: Viewer, id: string): Promise<AlbumRow | undefined> {
  const { rows } = await db.query<AlbumRow>(`${SELECT_ALBUM} AND a.id = $3`, [
    ...viewerValues(viewer),
    id,
  ]);
  return rows[0];
}

export async function insertAlbum(db: Db, viewer: Viewer, input: AlbumInput): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO albums (family_id, created_by, title, description, visibility)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [...viewerValues(viewer), input.title, input.description, input.visibility],
  );
  return rows[0]!.id;
}

export async function updateAlbum(
  db: Db,
  id: string,
  version: number,
  input: AlbumInput,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE albums SET title = $1, description = $2, visibility = $3, version = version + 1
      WHERE id = $4 AND version = $5`,
    [input.title, input.description, input.visibility, id, version],
  );
  return rowCount === 1;
}

export async function deleteAlbum(db: Db, id: string): Promise<void> {
  await db.query('DELETE FROM albums WHERE id = $1', [id]);
}

/** Ignores items this person cannot see. Returns how many were added. */
export async function addToAlbum(
  db: Db,
  viewer: Viewer,
  albumId: string,
  mediaIds: string[],
): Promise<number> {
  const { rowCount } = await db.query(
    `INSERT INTO album_media (album_id, media_id, family_id)
     SELECT $3, m.id, m.family_id FROM media m
      WHERE ${VISIBLE_MEDIA} AND m.trashed_at IS NULL AND m.id = ANY($4::uuid[])
     ON CONFLICT DO NOTHING`,
    [...viewerValues(viewer), albumId, mediaIds],
  );
  return rowCount ?? 0;
}

export async function removeFromAlbum(db: Db, albumId: string, mediaId: string): Promise<void> {
  await db.query('DELETE FROM album_media WHERE album_id = $1 AND media_id = $2', [
    albumId,
    mediaId,
  ]);
}

/** Which of these items this person can see, without those in the trash. */
export async function visibleMedia(db: Db, viewer: Viewer, ids: string[]): Promise<Set<string>> {
  const { rows } = await db.query<{ id: string }>(
    `SELECT m.id FROM media m
      WHERE ${VISIBLE_MEDIA} AND m.trashed_at IS NULL AND m.id = ANY($3::uuid[])
      ORDER BY m.taken_at, m.id`,
    [...viewerValues(viewer), ids],
  );
  return new Set(rows.map((row) => row.id));
}
