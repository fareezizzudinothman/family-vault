export const BOX = { width: 180, height: 142 };
const GAP = { person: 28, group: 48, generation: 84 };
const SWEEPS = 12;

/**
 * Places people in rows by generation. Partners share a row and stand together; children
 * are placed as close as possible below their parents. Boxes never overlap.
 * @param {import('./tree-graph.js').Graph} graph
 * @param {Set<string>} hidden
 * @returns {{ nodes: Map<string, { x: number, y: number }>, width: number, height: number }}
 */
export function layoutTree(graph, hidden) {
  const visible = [...graph.people.keys()].filter((id) => !hidden.has(id));
  const near = (edges, id) => (edges.get(id) ?? []).filter((other) => !hidden.has(other));
  const groups = groupPartners(visible, (id) => near(graph.spouses, id));
  const groupOf = new Map(groups.flatMap((group) => group.members.map((id) => [id, group])));

  assignRows(groups, groupOf, (id) => near(graph.parents, id));
  const rowCount = Math.max(-1, ...groups.map((group) => group.row)) + 1;
  const rows = Array.from({ length: rowCount }, (_, row) => groups.filter((g) => g.row === row));

  const centers = new Map();
  const place = (group, left) => {
    group.left = left;
    group.members.forEach((id, index) => {
      centers.set(id, left + index * (BOX.width + GAP.person) + BOX.width / 2);
    });
  };
  for (const row of rows) placeRow(row, () => 0, place);

  // Pull each row towards the row above, then the row below, until things settle.
  const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const wish = (edges) => (group) => {
    const offsets = group.members.flatMap((id) =>
      near(edges, id).length
        ? [mean(near(edges, id).map((other) => centers.get(other))) - centers.get(id)]
        : [],
    );
    return group.left + (offsets.length ? mean(offsets) : 0);
  };
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    const down = sweep % 2 === 0;
    const order = down ? rows : rows.toReversed();
    for (const row of order) placeRow(row, wish(down ? graph.parents : graph.children), place);
  }

  const left = Math.min(...groups.map((group) => group.left), Infinity);
  const nodes = new Map(
    visible.map((id) => [
      id,
      {
        x: centers.get(id) - left - BOX.width / 2,
        y: groupOf.get(id).row * (BOX.height + GAP.generation),
      },
    ]),
  );
  return {
    nodes,
    width: Math.max(0, ...[...nodes.values()].map(({ x }) => x + BOX.width)),
    height: rowCount ? rowCount * (BOX.height + GAP.generation) - GAP.generation : 0,
  };
}

/** People connected by marriage form one group. Someone with two partners stands between them. */
function groupPartners(ids, spousesOf) {
  const groups = [];
  const seen = new Set();
  // Start at the ends of a chain, so partners end up next to each other.
  const byPartners = ids.toSorted((a, b) => spousesOf(a).length - spousesOf(b).length);
  const order = new Map(ids.map((id, index) => [id, index]));
  for (const start of byPartners) {
    if (seen.has(start)) continue;
    const members = [];
    const visit = (id) => {
      seen.add(id);
      members.push(id);
      for (const spouse of spousesOf(id)) if (!seen.has(spouse)) visit(spouse);
    };
    visit(start);
    groups.push({
      members,
      row: 0,
      left: 0,
      width: members.length * (BOX.width + GAP.person) - GAP.person,
      order: Math.min(...members.map((id) => order.get(id))),
    });
  }
  return groups.sort((a, b) => a.order - b.order);
}

/** Children go below their parents; people without parents go right above their children. */
function assignRows(groups, groupOf, parentsOf) {
  const parentGroups = new Map(
    groups.map((group) => [
      group,
      new Set(group.members.flatMap((id) => parentsOf(id).map((parent) => groupOf.get(parent)))),
    ]),
  );
  for (const [group, parents] of parentGroups) parents.delete(group);
  // The limit ends the loop for the rare families whose marriages form a circle.
  for (let round = 0, changed = true; changed && round < groups.length; round++) {
    changed = false;
    for (const [group, parents] of parentGroups) {
      const row = Math.max(0, ...[...parents].map((parent) => parent.row + 1));
      if (row !== group.row && row <= groups.length) {
        group.row = row;
        changed = true;
      }
    }
  }
  for (const group of groups) {
    if (parentGroups.get(group).size > 0) continue;
    const below = groups.filter((other) => parentGroups.get(other).has(group));
    if (below.length) group.row = Math.max(0, Math.min(...below.map((other) => other.row)) - 1);
  }
}

/** Puts groups where they wish to be, in that order, moving them only to avoid overlap. */
function placeRow(row, wish, place) {
  // Whole numbers: siblings wish for the same place, and then the eldest comes first.
  const middle = ({ group, left }) => Math.round(left + group.width / 2);
  const wished = row
    .map((group) => ({ group, left: wish(group) }))
    .sort((a, b) => middle(a) - middle(b) || a.group.order - b.group.order);
  let edge = -Infinity;
  const placed = wished.map(({ group, left }) => {
    const actual = Math.max(left, edge);
    edge = actual + group.width + GAP.group;
    return { group, left: actual, shift: actual - left };
  });
  // Moving only to the right would make the tree drift, so spread the correction.
  const drift = placed.reduce((sum, { shift }) => sum + shift, 0) / (placed.length || 1);
  for (const { group, left } of placed) place(group, left - drift);
}
