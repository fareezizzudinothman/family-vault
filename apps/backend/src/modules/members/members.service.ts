import type { ReadStream } from 'node:fs';
import type pg from 'pg';
import type { Logger } from 'pino';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import type { LocalStorageService } from '../../services/storage/local-storage.service.js';
import { AppError } from '../../utils/app-error.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { AuthContext } from '../auth/auth.types.js';
import { lockFamily } from '../users/users.repository.js';
import * as repository from './members.repository.js';
import type { Member, MemberEvent, MemberSummary, Relative } from './members.repository.js';
import {
  LIST_NAMES,
  LISTS,
  type EventInput,
  type ListName,
  type MemberInput,
  type RelationshipInput,
} from './members.schemas.js';
import { loadTree, type FamilyTree } from './tree.js';
import { createProfilePhoto } from './photo.js';

export type TimelineEntry = Omit<MemberEvent, 'id'> & { id: string | null };
export type MemberView = Omit<Member, 'photoKey'> & {
  hasPhoto: boolean;
  relatives: Relative[];
  timeline: TimelineEntry[];
} & Partial<Record<ListName, unknown[]>>;

const notFound = (message = 'This family member was not found.') =>
  new AppError(404, 'NOT_FOUND', message);

export class MembersService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly storage: LocalStorageService,
    private readonly logger: Logger,
  ) {}

  list(auth: AuthContext, archived: boolean): Promise<MemberSummary[]> {
    return repository.listMembers(this.pool, auth.user.familyId, archived);
  }

  tree(auth: AuthContext): Promise<FamilyTree> {
    return loadTree(this.pool, auth.user.familyId);
  }

  async get(auth: AuthContext, id: string): Promise<MemberView> {
    const { photoKey, ...member } = await this.find(this.pool, auth, id);
    const allowed = LIST_NAMES.filter(
      (name) =>
        name !== 'identifications' || auth.user.permissions.includes(LISTS[name].permission),
    );
    const [relatives, events, lists] = await Promise.all([
      repository.listRelatives(this.pool, auth.user.familyId, id),
      repository.listEvents(this.pool, id),
      Promise.all(allowed.map((name) => repository.getList(this.pool, name, id))),
    ]);
    return {
      ...member,
      hasPhoto: photoKey !== null,
      relatives,
      timeline: buildTimeline(member, relatives, events),
      ...Object.fromEntries(allowed.map((name, index) => [name, lists[index]])),
    };
  }

  async create(auth: AuthContext, input: MemberInput, ip: string): Promise<string> {
    return withTransaction(this.pool, async (db) => {
      const id = await explainConflicts(() =>
        repository.insertMember(db, auth.user.familyId, auth.user.id, input),
      );
      await this.audit(db, auth, 'members.created', id, ip);
      return id;
    });
  }

  async update(
    auth: AuthContext,
    id: string,
    version: number,
    input: MemberInput,
    ip: string,
  ): Promise<void> {
    await this.edit(auth, id, version, async (db, member) => {
      await explainConflicts(() => repository.updateMember(db, id, input));
      // Names only: the activity log must not become a second copy of personal data.
      const changed = Object.entries(input).filter(
        ([field, value]) => member[field as keyof MemberInput] !== value,
      );
      await this.audit(db, auth, 'members.updated', id, ip, {
        fields: changed.map(([field]) => field),
      });
    });
  }

  async updateList(
    auth: AuthContext,
    id: string,
    name: ListName,
    version: number,
    items: Record<string, unknown>[],
    ip: string,
  ): Promise<void> {
    await this.edit(auth, id, version, async (db) => {
      await repository.replaceList(db, name, auth.user.familyId, id, items);
      await this.audit(db, auth, 'members.updated', id, ip, { fields: [name] });
    });
  }

  async setArchived(auth: AuthContext, id: string, archived: boolean, ip: string): Promise<void> {
    await withTransaction(this.pool, async (db) => {
      const member = await this.find(db, auth, id);
      if (member.archived === archived) return;
      await explainConflicts(() => repository.setArchived(db, id, archived));
      await this.audit(db, auth, archived ? 'members.archived' : 'members.restored', id, ip);
    });
  }

  // Photo

  async setPhoto(auth: AuthContext, id: string, upload: Buffer, ip: string): Promise<void> {
    await this.find(this.pool, auth, id);
    const photo = await createProfilePhoto(upload);
    const key = await this.storage.saveFile('profiles', 'webp', photo);
    try {
      await this.replacePhoto(auth, id, key, ip);
    } catch (error) {
      await this.storage.deleteFile(key);
      throw error;
    }
  }

  async removePhoto(auth: AuthContext, id: string, ip: string): Promise<void> {
    await this.replacePhoto(auth, id, null, ip);
  }

  async getPhoto(auth: AuthContext, id: string): Promise<{ stream: ReadStream; size: number }> {
    const { photoKey } = await this.find(this.pool, auth, id);
    if (!photoKey) throw notFound('This person has no photo.');
    return this.storage.getFile(photoKey);
  }

  private async replacePhoto(
    auth: AuthContext,
    id: string,
    key: string | null,
    ip: string,
  ): Promise<void> {
    const previous = await withTransaction(this.pool, async (db) => {
      const result = await repository.setPhoto(db, auth.user.familyId, id, key);
      if (!result) throw notFound();
      await this.audit(db, auth, 'members.updated', id, ip, { fields: ['photo'] });
      return result.previous;
    });
    if (!previous) return;
    // The new state is already saved, so a leftover file is only worth a log entry.
    await this.storage.deleteFile(previous).catch((error: Error) => {
      this.logger.error({ reason: error.message }, 'An old profile photo was not removed');
    });
  }

  // Relationships

  async addRelationship(
    auth: AuthContext,
    id: string,
    { type, relatedId }: RelationshipInput,
    ip: string,
  ): Promise<void> {
    const invalid = (message: string) =>
      new AppError(409, 'INVALID_RELATIONSHIP', message, { relatedId: message });
    if (id === relatedId) throw invalid('Choose another person.');

    await withTransaction(this.pool, async (db) => {
      // One relationship change at a time, so two changes cannot form a loop together.
      await lockFamily(db, auth.user.familyId);
      const person = await this.find(db, auth, id);
      const other = await this.find(db, auth, relatedId);

      let added: boolean;
      if (type === 'spouse') {
        const [first, second] = [id, relatedId].sort() as [string, string];
        if (
          (await repository.isAncestor(db, id, relatedId)) ||
          (await repository.isAncestor(db, relatedId, id))
        ) {
          throw invalid('One of them is a parent or ancestor of the other.');
        }
        added = await repository.insertRelationship(db, auth.user.familyId, type, first, second);
      } else {
        // "Add a parent" and "add a child" are the same link seen from two sides.
        const [parent, child] = type === 'parent' ? [other, person] : [person, other];
        if (await repository.isAncestor(db, child.id, parent.id)) {
          throw invalid('This would make someone their own ancestor.');
        }
        if (parent.dateOfBirth && child.dateOfBirth && parent.dateOfBirth >= child.dateOfBirth) {
          throw invalid('A parent must be older than the child. Check the dates of birth.');
        }
        added = await repository.insertRelationship(
          db,
          auth.user.familyId,
          'parent',
          parent.id,
          child.id,
        );
      }
      if (!added) throw invalid('This relationship already exists.');
      await this.audit(db, auth, 'members.relationship_added', id, ip, { type, relatedId });
    });
  }

  async removeRelationship(
    auth: AuthContext,
    id: string,
    relationshipId: string,
    ip: string,
  ): Promise<void> {
    await withTransaction(this.pool, async (db) => {
      const { familyId } = auth.user;
      if (!(await repository.deleteRelationship(db, familyId, id, relationshipId))) {
        throw notFound('This relationship was not found.');
      }
      await this.audit(db, auth, 'members.relationship_removed', id, ip);
    });
  }

  // Timeline

  async addEvent(auth: AuthContext, id: string, event: EventInput, ip: string): Promise<void> {
    await withTransaction(this.pool, async (db) => {
      await this.find(db, auth, id);
      await repository.insertEvent(db, auth.user.familyId, id, event);
      await this.audit(db, auth, 'members.event_added', id, ip);
    });
  }

  async removeEvent(auth: AuthContext, id: string, eventId: string, ip: string): Promise<void> {
    await withTransaction(this.pool, async (db) => {
      if (!(await repository.deleteEvent(db, auth.user.familyId, id, eventId))) {
        throw notFound('This event was not found.');
      }
      await this.audit(db, auth, 'members.event_removed', id, ip);
    });
  }

  private async find(db: pg.Pool | pg.PoolClient, auth: AuthContext, id: string): Promise<Member> {
    const member = await repository.findMember(db, auth.user.familyId, id);
    if (!member) throw notFound();
    return member;
  }

  /** Runs an edit only if nobody else changed the member since the caller loaded it. */
  private async edit(
    auth: AuthContext,
    id: string,
    version: number,
    work: (db: pg.PoolClient, member: Member) => Promise<void>,
  ): Promise<void> {
    await withTransaction(this.pool, async (db) => {
      const member = await this.find(db, auth, id);
      if (!(await repository.claimVersion(db, auth.user.familyId, id, version))) {
        throw new AppError(
          409,
          'CHANGED_MEANWHILE',
          'Someone else changed this profile. Reload the page and try again.',
        );
      }
      await work(db, member);
    });
  }

  private audit(
    db: pg.PoolClient,
    auth: AuthContext,
    action: string,
    id: string,
    ip: string,
    details: Record<string, unknown> = {},
  ): Promise<void> {
    return recordAudit(db, {
      familyId: auth.user.familyId,
      actorId: auth.user.id,
      action,
      target: { type: 'member', id },
      details,
      ip,
    });
  }
}

/** Turns database constraint errors into messages for the form. */
async function explainConflicts<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const messages: Record<string, [field: string, message: string]> = {
      family_members_person_key: [
        'fullName',
        'Someone with this name and date of birth already exists.',
      ],
      family_members_user_key: ['userId', 'This account is already linked to someone else.'],
      family_members_user_fkey: ['userId', 'This account was not found.'],
    };
    const known = messages[(error as { constraint?: string }).constraint ?? ''];
    if (!known) throw error;
    throw new AppError(409, 'CONFLICT', known[1], { [known[0]]: known[1] });
  }
}

/** Saved events plus those that follow from other data. Derived ones have no ID. */
function buildTimeline(
  member: Pick<Member, 'dateOfBirth' | 'dateOfDeath'>,
  relatives: Relative[],
  events: MemberEvent[],
): TimelineEntry[] {
  const derived: TimelineEntry[] = [];
  const add = (happenedOn: string | null, title: string) => {
    if (happenedOn) derived.push({ id: null, happenedOn, title, description: null });
  };
  add(member.dateOfBirth, 'Born');
  for (const child of relatives.filter(({ relation }) => relation === 'child')) {
    add(child.dateOfBirth, `${child.nickname ?? child.fullName} was born`);
  }
  add(member.dateOfDeath, 'Passed away');
  return [...derived, ...events].sort((a, b) => a.happenedOn.localeCompare(b.happenedOn));
}
