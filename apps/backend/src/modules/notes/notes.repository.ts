import type pg from 'pg';
import type { NoteInput } from './notes.schemas.js';

type Db = pg.Pool | pg.PoolClient;

export type Note = Omit<NoteInput, 'documentIds' | 'memberIds'> & {
  id: string;
  version: number;
  archived: boolean;
  /** For everyone who sees the note. */
  pinned: boolean;
  createdBy: string | null;
  author: string | null;
  updatedAt: string;
  people: { id: string; name: string }[];
};

export const NOTE_COLUMNS = {
  name: 'name',
  body: 'body',
  category: 'category',
  visibility: 'visibility',
  tags: 'tags',
} as const satisfies Partial<Record<keyof NoteInput, string>>;

/** Contains private notes of others: `NotesService` leaves them out. */
export async function findNotes(db: Db, familyId: string, id?: string): Promise<Note[]> {
  const { rows } = await db.query<Note>(
    `SELECT n.id, n.version, n.archived_at IS NOT NULL AS archived, n.name, n.body, n.category,
            n.visibility, n.tags, n.pinned, n.created_by AS "createdBy", u.display_name AS author,
            n.updated_at AS "updatedAt",
            (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.full_name)
                             ORDER BY lower(m.full_name)), '[]')
               FROM note_members l JOIN family_members m ON m.id = l.member_id
              WHERE l.note_id = n.id) AS people
       FROM notes n LEFT JOIN users u ON u.id = n.created_by
      WHERE n.family_id = $1 AND ($2::uuid IS NULL OR n.id = $2)
      ORDER BY n.pinned DESC, n.updated_at DESC, n.id`,
    [familyId, id ?? null],
  );
  return rows;
}

export async function setPeople(
  db: Db,
  familyId: string,
  noteId: string,
  memberIds: string[],
): Promise<void> {
  await db.query('DELETE FROM note_members WHERE family_id = $1 AND note_id = $2', [
    familyId,
    noteId,
  ]);
  await db.query(
    `INSERT INTO note_members (family_id, note_id, member_id)
     SELECT $1, $2, unnest($3::uuid[])`,
    [familyId, noteId, memberIds],
  );
}

export async function setPinned(
  db: Db,
  familyId: string,
  id: string,
  pinned: boolean,
): Promise<void> {
  await db.query('UPDATE notes SET pinned = $3 WHERE family_id = $1 AND id = $2', [
    familyId,
    id,
    pinned,
  ]);
}

export async function findFavourites(db: Db, userId: string): Promise<Set<string>> {
  const { rows } = await db.query<{ id: string }>(
    'SELECT note_id AS id FROM note_favourites WHERE user_id = $1',
    [userId],
  );
  return new Set(rows.map(({ id }) => id));
}

export async function setFavourite(
  db: Db,
  { userId, familyId }: { userId: string; familyId: string },
  noteId: string,
  favourite: boolean,
): Promise<void> {
  await db.query(
    favourite
      ? `INSERT INTO note_favourites (user_id, note_id, family_id) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`
      : 'DELETE FROM note_favourites WHERE user_id = $1 AND note_id = $2 AND family_id = $3',
    [userId, noteId, familyId],
  );
}

/** Only from the trash. Links go with it; documents, photos and people stay. */
export async function deleteNote(db: Db, familyId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query(
    'DELETE FROM notes WHERE family_id = $1 AND id = $2 AND archived_at IS NOT NULL',
    [familyId, id],
  );
  return rowCount === 1;
}
