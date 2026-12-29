import type pg from 'pg';

export interface TreeMember {
  id: string;
  fullName: string;
  nickname: string | null;
  gender: 'male' | 'female' | null;
  dateOfBirth: string | null;
  dateOfDeath: string | null;
  userId: string | null;
  hasPhoto: boolean;
  archived: boolean;
}
/** parent: `from` is a parent of `to`. spouse: the order has no meaning. */
export interface TreeLink {
  type: 'parent' | 'spouse';
  from: string;
  to: string;
}
export interface TreeProblem {
  memberIds: string[];
  message: string;
}
export interface FamilyTree {
  members: TreeMember[];
  links: TreeLink[];
  problems: TreeProblem[];
}

/** Archived people stay in the tree only while they connect others. */
export async function loadTree(pool: pg.Pool, familyId: string): Promise<FamilyTree> {
  const [members, links] = await Promise.all([
    pool.query<TreeMember>(
      `SELECT m.id, m.full_name AS "fullName", m.nickname, m.gender,
              m.date_of_birth AS "dateOfBirth", m.date_of_death AS "dateOfDeath",
              m.user_id AS "userId", m.photo_key IS NOT NULL AS "hasPhoto",
              m.archived_at IS NOT NULL AS archived
         FROM family_members m
        WHERE m.family_id = $1 AND (m.archived_at IS NULL OR EXISTS (
          SELECT 1 FROM member_relationships r WHERE m.id IN (r.member_id, r.related_id)))
        ORDER BY m.date_of_birth NULLS LAST, lower(m.full_name), m.id`,
      [familyId],
    ),
    pool.query<TreeLink>(
      `SELECT type, member_id AS "from", related_id AS "to"
         FROM member_relationships WHERE family_id = $1 ORDER BY created_at, id`,
      [familyId],
    ),
  ]);
  return {
    members: members.rows,
    links: links.rows,
    problems: findProblems(members.rows, links.rows),
  };
}

const MIN_PARENT_AGE = 12;
const yearsLater = (date: string, years: number) =>
  `${String(Number(date.slice(0, 4)) + years).padStart(4, '0')}${date.slice(4)}`;

/**
 * Links are checked when they are added, but dates can change afterwards. These are
 * reported instead of refused, because old family records are often uncertain.
 */
export function findProblems(members: TreeMember[], links: TreeLink[]): TreeProblem[] {
  const byId = new Map(members.map((member) => [member.id, member]));
  const parentCount = new Map<string, number>();
  const problems: TreeProblem[] = [];
  for (const { type, from, to } of links) {
    if (type !== 'parent') continue;
    parentCount.set(to, (parentCount.get(to) ?? 0) + 1);
    const [parent, child] = [byId.get(from), byId.get(to)];
    if (!parent || !child?.dateOfBirth) continue;
    const report = (message: string) => problems.push({ memberIds: [from, to], message });
    if (parent.dateOfBirth && child.dateOfBirth < yearsLater(parent.dateOfBirth, MIN_PARENT_AGE)) {
      report(
        `${parent.fullName} would be younger than ${MIN_PARENT_AGE} at the birth of ${child.fullName}.`,
      );
    }
    if (parent.dateOfDeath && child.dateOfBirth > yearsLater(parent.dateOfDeath, 1)) {
      report(`${child.fullName} was born more than a year after ${parent.fullName} passed away.`);
    }
  }
  for (const [id, count] of parentCount) {
    if (count > 2) {
      const name = byId.get(id)?.fullName ?? 'Someone';
      problems.push({ memberIds: [id], message: `${name} has more than two parents.` });
    }
  }
  return problems;
}
