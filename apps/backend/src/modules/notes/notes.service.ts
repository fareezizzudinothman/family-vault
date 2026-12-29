import type pg from 'pg';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import { AppError } from '../../utils/app-error.js';
import { conflict } from '../../utils/rows.js';
import type { AuthContext } from '../auth/auth.types.js';
import { OwnedItems } from '../records/owned-items.js';
import type { SettingsService } from '../settings/settings.service.js';
import * as repository from './notes.repository.js';
import type { Note } from './notes.repository.js';
import type { NoteInput } from './notes.schemas.js';

export class NotesService extends OwnedItems<Note, NoteInput, never> {
  constructor(pool: pg.Pool, settings: Pick<SettingsService, 'current'>) {
    super(pool, settings, {
      table: 'notes',
      singular: 'note',
      hasPhotos: true,
      columns: repository.NOTE_COLUMNS,
      records: {},
      conflicts: { note_members_member_fkey: ['memberIds', 'A chosen person was not found.'] },
    });
  }

  protected load(familyId: string, id?: string) {
    return repository.findNotes(this.pool, familyId, id);
  }

  /** Private notes are only for whoever wrote them, not even for administrators. */
  protected override maySee({ visibility, createdBy }: Note, auth: AuthContext): boolean {
    return visibility === 'family' || createdBy === auth.user.id;
  }

  protected override present(note: Note, auth: AuthContext): Note {
    return auth.user.permissions.includes('members.view') ? note : { ...note, people: [] };
  }

  protected override afterSave(
    db: pg.PoolClient,
    familyId: string,
    id: string,
    { memberIds }: NoteInput,
  ) {
    return repository.setPeople(db, familyId, id, memberIds);
  }

  override async list(auth: AuthContext) {
    const [notes, favourites] = await Promise.all([
      super.list(auth),
      repository.findFavourites(this.pool, auth.user.id),
    ]);
    return notes.map((note) => ({ ...note, favourite: favourites.has(note.id) }));
  }

  override async get(auth: AuthContext, id: string) {
    const [note, favourites] = await Promise.all([
      super.get(auth, id),
      repository.findFavourites(this.pool, auth.user.id),
    ]);
    return { ...note, favourite: favourites.has(id) };
  }

  override async update(
    auth: AuthContext,
    id: string,
    version: number,
    input: NoteInput,
    ip: string,
  ): Promise<void> {
    const { createdBy, people } = await this.find(auth, id);
    if (input.visibility === 'private' && createdBy !== auth.user.id) {
      throw conflict('visibility', 'Only the person who wrote this can make it private.');
    }
    // Whoever cannot see the people sends none, and must not remove them that way.
    const memberIds = auth.user.permissions.includes('members.view')
      ? input.memberIds
      : people.map((person) => person.id);
    await super.update(auth, id, version, { ...input, memberIds }, ip);
  }

  /** For everyone who sees the note. */
  async setPinned(auth: AuthContext, id: string, pinned: boolean, ip: string): Promise<void> {
    if ((await this.find(auth, id)).pinned === pinned) return;
    await withTransaction(this.pool, async (db) => {
      await repository.setPinned(db, auth.user.familyId, id, pinned);
      await this.audit(db, auth, `notes.${pinned ? 'pinned' : 'unpinned'}`, id, ip);
    });
  }

  /** Only for this person. */
  async setFavourite(auth: AuthContext, id: string, favourite: boolean): Promise<void> {
    await this.find(auth, id);
    const { id: userId, familyId } = auth.user;
    await repository.setFavourite(this.pool, { userId, familyId }, id, favourite);
  }

  /** Deletes a note in the trash for good. Those of others need a permission. */
  async remove(auth: AuthContext, id: string, ip: string): Promise<void> {
    const { createdBy, archived } = await this.find(auth, id);
    if (createdBy !== auth.user.id && !auth.user.permissions.includes('notes.delete')) {
      throw new AppError(403, 'NOT_ALLOWED', 'You do not have permission to do this.');
    }
    const refused = new AppError(409, 'NOT_IN_TRASH', 'Move the note to the trash first.');
    if (!archived) throw refused;
    await withTransaction(this.pool, async (db) => {
      if (!(await repository.deleteNote(db, auth.user.familyId, id))) throw refused;
      await this.audit(db, auth, 'notes.deleted', id, ip);
    });
  }

  /** For the start page. */
  async pinned(auth: AuthContext, limit: number) {
    const notes = await this.load(auth.user.familyId);
    return notes
      .filter((note) => note.pinned && !note.archived && this.maySee(note, auth))
      .slice(0, limit)
      .map(({ id, name, category, updatedAt }) => ({ id, name, category, updatedAt }));
  }
}
