import { describe, expect, it } from 'vitest';
import { createPdf } from '../../frontend/src/js/utils/export-image.js';
import {
  bloodline,
  buildGraph,
  hiddenPeople,
  kinship,
} from '../../frontend/src/js/utils/tree-graph.js';
import { BOX, layoutTree } from '../../frontend/src/js/utils/tree-layout.js';
import { findProblems, type TreeMember } from '../../backend/src/modules/members/tree.js';

const m = 'male';
const f = 'female';

/** Three generations with in-laws, a cousin and a second cousin line. */
const people: Record<string, string> = {
  greatGrandpa: m,
  grandpa: m,
  grandma: f,
  grandUncle: m,
  father: m,
  mother: f,
  aunt: f,
  auntHusband: m,
  me: f,
  brother: m,
  brotherWife: f,
  cousin: m,
  husband: m,
  husbandMother: f,
  son: m,
  nephew: m,
  grandUncleSon: m,
  secondCousin: f,
};
const parentLinks: [parent: string, child: string][] = [
  ['greatGrandpa', 'grandpa'],
  ['greatGrandpa', 'grandUncle'],
  ['grandpa', 'father'],
  ['grandma', 'father'],
  ['grandpa', 'aunt'],
  ['grandma', 'aunt'],
  ['father', 'me'],
  ['mother', 'me'],
  ['father', 'brother'],
  ['mother', 'brother'],
  ['aunt', 'cousin'],
  ['me', 'son'],
  ['husband', 'son'],
  ['husbandMother', 'husband'],
  ['brother', 'nephew'],
  ['grandUncle', 'grandUncleSon'],
  ['grandUncleSon', 'secondCousin'],
];
const couples = [
  ['grandpa', 'grandma'],
  ['father', 'mother'],
  ['aunt', 'auntHusband'],
  ['brother', 'brotherWife'],
  ['me', 'husband'],
];
const graph = buildGraph(
  Object.entries(people).map(([id, gender]) => ({ id, gender })),
  [
    ...parentLinks.map(([from, to]) => ({ type: 'parent', from, to })),
    ...couples.map(([from, to]) => ({ type: 'spouse', from: from!, to: to! })),
  ],
);

describe('kinship', () => {
  it('names relatives as seen from one person', () => {
    expect(Object.fromEntries(kinship(graph, 'me'))).toEqual({
      me: 'This person',
      father: 'Father',
      mother: 'Mother',
      grandpa: 'Grandfather',
      grandma: 'Grandmother',
      greatGrandpa: 'Great-grandfather',
      grandUncle: 'Great-uncle',
      grandUncleSon: 'First cousin, 1 generation apart',
      secondCousin: 'Second cousin',
      aunt: 'Aunt',
      auntHusband: "Aunt's husband",
      brother: 'Brother',
      brotherWife: "Brother's wife",
      cousin: 'First cousin',
      husband: 'Husband',
      husbandMother: "Husband's mother",
      son: 'Son',
      nephew: 'Nephew',
    });
    expect(kinship(graph, 'greatGrandpa').get('son')).toBe('Great-great-grandson');
  });

  it('uses neutral words without a gender and leaves out strangers', () => {
    const small = buildGraph(
      [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      [{ type: 'parent', from: 'a', to: 'b' }],
    );
    expect(Object.fromEntries(kinship(small, 'b'))).toEqual({ a: 'Parent', b: 'This person' });
  });
});

describe('collapsing', () => {
  it('hides descendants and partners who only belong through them', () => {
    const hidden = hiddenPeople(graph, new Set(['father']));
    expect([...hidden].sort()).toEqual(['brother', 'brotherWife', 'me', 'nephew', 'son']);
    // The husband has his own mother in the tree, so he stays.
    expect(hidden.has('husband')).toBe(false);
    expect(hiddenPeople(graph, new Set()).size).toBe(0);
  });
});

type Graph = ReturnType<typeof buildGraph>;
function checkLayout(tree: Graph, { nodes, width, height }: ReturnType<typeof layoutTree>) {
  const list = [...nodes.values()];
  for (const [index, a] of list.entries()) {
    expect(a.x).toBeGreaterThanOrEqual(-0.01);
    expect(a.x + BOX.width).toBeLessThanOrEqual(width + 0.01);
    expect(a.y + BOX.height).toBeLessThanOrEqual(height);
    for (const b of list.slice(index + 1)) {
      if (a.y === b.y) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(BOX.width);
    }
  }
  for (const [id, parents] of tree.parents) {
    for (const parent of parents) expect(nodes.get(parent)!.y).toBeLessThan(nodes.get(id)!.y);
  }
  for (const [id, spouses] of tree.spouses) {
    for (const spouse of spouses) expect(nodes.get(spouse)!.y).toBe(nodes.get(id)!.y);
  }
}

describe('layout', () => {
  it('puts generations in rows, partners together and in-laws next to them', () => {
    const layout = layoutTree(graph, new Set());
    checkLayout(graph, layout);
    const row = (id: string) => layout.nodes.get(id)!.y;
    expect(row('husbandMother')).toBe(row('father'));
    expect(row('cousin')).toBe(row('me'));
    expect(Math.abs(layout.nodes.get('father')!.x - layout.nodes.get('mother')!.x)).toBeLessThan(
      BOX.width * 1.5,
    );
  });

  it('puts siblings in the given order, eldest first', () => {
    const children = ['a', 'b', 'c', 'd', 'e'];
    const family = buildGraph(
      ['father', 'mother', ...children].map((id) => ({ id })),
      [
        { type: 'spouse', from: 'father', to: 'mother' },
        ...children.flatMap((to) => [
          { type: 'parent', from: 'father', to },
          { type: 'parent', from: 'mother', to },
        ]),
      ],
    );
    const { nodes } = layoutTree(family, new Set());
    const sorted = children.toSorted((a, b) => nodes.get(a)!.x - nodes.get(b)!.x);
    expect(sorted).toEqual(children);
  });

  it('handles nobody, one person, and hidden people', () => {
    expect(layoutTree(buildGraph([], []), new Set())).toMatchObject({ width: 0, height: 0 });
    const one = layoutTree(buildGraph([{ id: 'a' }], []), new Set());
    expect(one.nodes.get('a')).toEqual({ x: 0, y: 0 });
    const hidden = hiddenPeople(graph, new Set(['father']));
    expect(layoutTree(graph, hidden).nodes.has('me')).toBe(false);
  });

  it('never overlaps and keeps parents above children in random families', () => {
    let seed = 7;
    const random = (limit: number) => (seed = (seed * 48271) % 2147483647) % limit;
    for (let family = 0; family < 60; family++) {
      const generations = Array.from({ length: 2 + random(4) }, (_, g) =>
        Array.from({ length: 1 + random(9) }, (_, i) => `${g}-${i}`),
      );
      const links: { type: string; from: string; to: string }[] = [];
      generations.forEach((generation, g) => {
        for (let i = 0; i + 1 < generation.length; i += 2) {
          if (random(3))
            links.push({ type: 'spouse', from: generation[i]!, to: generation[i + 1]! });
        }
        const above = generations[g - 1];
        for (const child of above ? generation : []) {
          if (random(4))
            links.push({ type: 'parent', from: above![random(above!.length)]!, to: child });
        }
      });
      const tree = buildGraph(
        generations.flat().map((id) => ({ id })),
        links,
      );
      checkLayout(tree, layoutTree(tree, new Set()));
    }
  });

  it('lays out 500 people quickly', () => {
    const members = Array.from({ length: 500 }, (_, i) => ({ id: String(i) }));
    const links = members.slice(1).map(({ id }, i) => ({
      type: 'parent',
      from: String(Math.floor(i / 3)),
      to: id,
    }));
    const startedAt = performance.now();
    layoutTree(buildGraph(members, links), new Set());
    expect(performance.now() - startedAt).toBeLessThan(2_000);
  });
});

describe('PDF', () => {
  it('has a correct object table and contains the picture', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
    const pdf = Buffer.from(createPdf(jpeg, 1000, 500));
    const text = pdf.toString('latin1');
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf.includes(Buffer.from(jpeg))).toBe(true);
    const table = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(table, table + 4)).toBe('xref');
    const offsets = [...text.matchAll(/^(\d{10}) 00000 n $/gm)].map((match) => Number(match[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((offset, index) => {
      expect(text.slice(offset, offset + 7)).toBe(`${index + 1} 0 obj`);
    });
  });
});

describe('findProblems', () => {
  const person = (id: string, dateOfBirth: string | null, dateOfDeath: string | null = null) =>
    ({ id, fullName: id, dateOfBirth, dateOfDeath }) as TreeMember;
  const parent = (from: string, to: string) => ({ type: 'parent' as const, from, to });

  it('reports impossible dates and too many parents', () => {
    const members = [
      person('Young', '1985-01-01'),
      person('Late', '1950-01-01', '1980-01-01'),
      person('Fine', '1960-01-01', '1989-06-01'),
      person('Child', '1990-01-01'),
      person('Unknown', null),
    ];
    const links = [
      parent('Young', 'Child'),
      parent('Late', 'Child'),
      parent('Fine', 'Child'),
      parent('Child', 'Unknown'),
    ];
    expect(findProblems(members, links).map((problem) => problem.message)).toEqual([
      'Young would be younger than 12 at the birth of Child.',
      'Child was born more than a year after Late passed away.',
      'Child has more than two parents.',
    ]);
    expect(findProblems(members, [parent('Fine', 'Child')])).toEqual([]);
  });
});

it('the line of a person has ancestors, descendants and partners, but no siblings', () => {
  const members = ['grandpa', 'father', 'mother', 'aunt', 'me', 'child'].map((id) => ({ id }));
  const graph = buildGraph(members, [
    { type: 'parent', from: 'grandpa', to: 'father' },
    { type: 'parent', from: 'grandpa', to: 'aunt' },
    { type: 'spouse', from: 'father', to: 'mother' },
    { type: 'parent', from: 'father', to: 'me' },
    { type: 'parent', from: 'me', to: 'child' },
  ]);
  expect([...bloodline(graph, 'father')].sort()).toEqual([
    'child',
    'father',
    'grandpa',
    'me',
    'mother',
  ]);
});
