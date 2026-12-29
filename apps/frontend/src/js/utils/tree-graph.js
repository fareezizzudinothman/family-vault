/**
 * @typedef {{ id: string, gender?: string | null }} Person
 * @typedef {{ type: string, from: string, to: string }} Link
 * @typedef {{ people: Map<string, Person>, parents: Map<string, string[]>,
 *   children: Map<string, string[]>, spouses: Map<string, string[]> }} Graph
 */

/**
 * @param {Person[]} members
 * @param {Link[]} links
 * @returns {Graph}
 */
export function buildGraph(members, links) {
  const emptyLists = () => new Map(members.map(({ id }) => [id, /** @type {string[]} */ ([])]));
  const graph = {
    people: new Map(members.map((member) => [member.id, member])),
    parents: emptyLists(),
    children: emptyLists(),
    spouses: emptyLists(),
  };
  for (const { type, from, to } of links) {
    if (!graph.people.has(from) || !graph.people.has(to)) continue;
    if (type === 'parent') {
      graph.children.get(from)?.push(to);
      graph.parents.get(to)?.push(from);
    } else {
      graph.spouses.get(from)?.push(to);
      graph.spouses.get(to)?.push(from);
    }
  }
  return graph;
}

/**
 * Everyone reachable from `start` through `edges`, with the number of steps.
 * @param {Map<string, string[]>} edges
 * @param {string} start
 * @returns {Map<string, number>}
 */
function distances(edges, start) {
  const found = new Map([[start, 0]]);
  // A Map also visits entries added while looping, so this is a breadth-first search.
  for (const [id, distance] of found) {
    for (const next of edges.get(id) ?? []) if (!found.has(next)) found.set(next, distance + 1);
  }
  return found;
}

/**
 * A person with their ancestors, descendants and partners.
 * @param {Graph} graph
 * @param {string} id
 * @returns {Set<string>}
 */
export const bloodline = (graph, id) =>
  new Set([
    ...distances(graph.parents, id).keys(),
    ...distances(graph.children, id).keys(),
    ...(graph.spouses.get(id) ?? []),
  ]);

/**
 * People hidden because someone above them is collapsed: all descendants, and partners
 * who have no parents of their own in the tree.
 * @param {Graph} graph
 * @param {Set<string>} collapsed
 * @returns {Set<string>}
 */
export function hiddenPeople(graph, collapsed) {
  const hidden = new Set();
  for (const id of collapsed) {
    for (const [descendant, distance] of distances(graph.children, id)) {
      if (distance > 0) hidden.add(descendant);
    }
  }
  for (const id of [...hidden]) {
    for (const spouse of graph.spouses.get(id) ?? []) {
      if (graph.parents.get(spouse)?.length === 0) hidden.add(spouse);
    }
  }
  return hidden;
}

const word = (gender, male, female, neutral) =>
  gender === 'male' ? male : gender === 'female' ? female : neutral;
const greats = (count) => 'great-'.repeat(count);
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const ORDINALS = ['', 'first', 'second', 'third', 'fourth', 'fifth'];

/** `up` steps from the focus to the common ancestor, then `down` steps to the person. */
function bloodName(up, down, gender) {
  if (up === 0 && down === 0) return 'this person';
  if (down === 0) {
    if (up === 1) return word(gender, 'father', 'mother', 'parent');
    return greats(up - 2) + word(gender, 'grandfather', 'grandmother', 'grandparent');
  }
  if (up === 0) {
    if (down === 1) return word(gender, 'son', 'daughter', 'child');
    return greats(down - 2) + word(gender, 'grandson', 'granddaughter', 'grandchild');
  }
  if (up === 1 && down === 1) return word(gender, 'brother', 'sister', 'sibling');
  if (down === 1) return greats(up - 2) + word(gender, 'uncle', 'aunt', 'uncle or aunt');
  if (up === 1) return greats(down - 2) + word(gender, 'nephew', 'niece', 'nephew or niece');
  const degree = Math.min(up, down) - 1;
  const removed = Math.abs(up - down);
  const cousin = `${ORDINALS[degree] ?? `${degree}th`} cousin`;
  return removed ? `${cousin}, ${removed} generation${removed > 1 ? 's' : ''} apart` : cousin;
}

/**
 * Names how everyone is related to one person, for example "Grandmother" or "Brother's
 * wife". People without a known connection are left out.
 * @param {Graph} graph
 * @param {string} focus
 * @returns {Map<string, string>}
 */
export function kinship(graph, focus) {
  const bloodRelatives = (start) => {
    const best = new Map();
    for (const [ancestor, up] of distances(graph.parents, start)) {
      for (const [id, down] of distances(graph.children, ancestor)) {
        const known = best.get(id);
        if (!known || up + down < known.up + known.down) best.set(id, { up, down });
      }
    }
    return best;
  };
  const genderOf = (id) => graph.people.get(id)?.gender;
  const spouseName = (id) => word(genderOf(id), 'husband', 'wife', 'spouse');

  const names = new Map();
  const add = (id, name) => {
    if (!names.has(id)) names.set(id, capital(name));
  };
  const own = bloodRelatives(focus);
  for (const [id, { up, down }] of own) add(id, bloodName(up, down, genderOf(id)));
  for (const spouse of graph.spouses.get(focus) ?? []) add(spouse, spouseName(spouse));
  for (const [id, { up, down }] of own) {
    for (const spouse of graph.spouses.get(id) ?? []) {
      add(spouse, `${bloodName(up, down, genderOf(id))}'s ${spouseName(spouse)}`);
    }
  }
  for (const spouse of graph.spouses.get(focus) ?? []) {
    for (const [id, { up, down }] of bloodRelatives(spouse)) {
      add(id, `${spouseName(spouse)}'s ${bloodName(up, down, genderOf(id))}`);
    }
  }
  return names;
}
