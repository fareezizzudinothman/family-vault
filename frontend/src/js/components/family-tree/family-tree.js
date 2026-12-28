import { svg } from '../../utils/dom.js';
import { initials, tintOf } from '../../utils/person.js';
import { hiddenPeople, kinship } from '../../utils/tree-graph.js';
import { BOX, layoutTree } from '../../utils/tree-layout.js';

const PADDING = 24;
const MAX_NAME = 19;
const FACE = { y: 54, radius: 40 };
/** Each couple's children get the next colour. Clear on light and dark backgrounds. */
const COLOURS = ['#f0702f', '#3b82f0', '#d63f86', '#5da12d', '#8662e0', '#0fa39b'];
const CORNER = 16;
/** The light colours of the tint- classes, for exports. */
const TINTS = ['#f7d9c6', '#d5e6c0', '#cfe0f5', '#f5d2e2', '#f6e3ad', '#ddd7f7'];
const shorten = (text) => (text.length > MAX_NAME ? `${text.slice(0, MAX_NAME - 1)}…` : text);

/**
 * Draws the tree as an SVG element. Attributes hold light colours, which exports use;
 * on screen the stylesheet replaces them. `photos` holds a data URL per person.
 */
export function drawTree({ graph, focus, collapsed, zoom, photos, onToggle }) {
  const { nodes, width, height } = layoutTree(graph, hiddenPeople(graph, collapsed));
  const names = focus ? kinship(graph, focus) : new Map();
  const { lines, colours } = drawLines(graph, nodes);
  const total = { width: width + 2 * PADDING, height: height + 2 * PADDING };

  return svg(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      viewBox: `${-PADDING} ${-PADDING} ${total.width} ${total.height}`,
      width: total.width * zoom,
      height: total.height * zoom,
      'data-width': total.width,
      'data-height': total.height,
      'font-family': 'Barlow, system-ui, sans-serif',
      'aria-label': 'Family tree',
    },
    svg(
      'clipPath',
      { id: 'tree-face' },
      svg('circle', { cx: BOX.width / 2, cy: FACE.y, r: FACE.radius }),
    ),
    ...lines.map(({ draw }) => draw),
    ...[...nodes].map(([id, position]) =>
      personBox(graph.people.get(id), position, names.get(id), {
        isFocus: id === focus,
        photo: photos.get(id),
        colour: colours.get(id),
      }),
    ),
    ...[...nodes]
      .filter(([id]) => graph.children.get(id).length > 0)
      .map(([id, position]) =>
        toggle(graph.people.get(id), position, collapsed.has(id), () => onToggle(id)),
      ),
  );
}

function personBox(person, { x, y }, relation, { isFocus, photo, colour }) {
  const years = [person.dateOfBirth, person.dateOfDeath].map((date) => date?.slice(0, 4));
  const life = years[1] ? `${years[0] ?? '?'} – ${years[1]}` : years[0] ? `Born ${years[0]}` : '';
  const text = (content, offset, className, size, fill, weight) =>
    svg(
      'text',
      {
        x: BOX.width / 2,
        y: offset,
        class: className,
        fill,
        'font-size': size,
        'font-weight': weight,
        'text-anchor': 'middle',
      },
      content,
    );
  return svg(
    'a',
    {
      href: `#/members/${person.id}`,
      transform: `translate(${x} ${y})`,
      'data-id': person.id,
      class: isFocus ? 'tree-focus' : undefined,
      opacity: person.archived ? 0.6 : undefined,
    },
    svg('title', {}, person.fullName),
    // Only visible while it moves.
    ...(isFocus
      ? [
          svg('rect', {
            class: 'tree-pulse',
            width: BOX.width,
            height: BOX.height,
            rx: 22,
            fill: '#93d455',
            opacity: 0,
          }),
        ]
      : []),
    svg('rect', {
      class: 'tree-box',
      width: BOX.width,
      height: BOX.height,
      rx: 22,
      fill: isFocus ? '#38751a' : '#ffffff',
      stroke: isFocus ? '#38751a' : (colour ?? '#aab6d2'),
      'stroke-width': 4,
    }),
    ...face(person, photo),
    text(
      shorten(person.nickname ?? person.fullName),
      118,
      'tree-name',
      17,
      isFocus ? '#ffffff' : '#13204a',
      700,
    ),
    text(life, 137, 'tree-detail', 14, isFocus ? '#ffffff' : '#56638a'),
    text(shorten(relation ?? ''), 155, 'tree-detail', 14, isFocus ? '#ffffff' : '#56638a', 600),
  );
}

/** A round photo, or coloured initials. */
function face(person, photo) {
  const center = { cx: BOX.width / 2, cy: FACE.y, r: FACE.radius };
  if (photo) {
    return [
      svg('image', {
        href: photo,
        x: center.cx - center.r,
        y: center.cy - center.r,
        width: 2 * center.r,
        height: 2 * center.r,
        'clip-path': 'url(#tree-face)',
      }),
    ];
  }
  const tint = tintOf(person.id);
  return [
    svg('circle', { ...center, class: `tree-tint tint-${tint}`, fill: TINTS[tint] }),
    svg(
      'text',
      {
        x: center.cx,
        y: center.cy + 10,
        class: 'tree-name tree-initials',
        fill: '#13204a',
        'font-size': 28,
        'font-weight': 700,
        'text-anchor': 'middle',
        'aria-hidden': 'true',
      },
      initials(person.fullName),
    ),
  ];
}

function toggle(person, { x, y }, isCollapsed, onToggle) {
  const label = `${isCollapsed ? 'Show' : 'Hide'} descendants of ${person.fullName}`;
  return svg(
    'g',
    {
      class: 'tree-toggle',
      role: 'button',
      tabindex: 0,
      'data-person': person.id,
      'aria-label': label,
      'aria-expanded': String(!isCollapsed),
      transform: `translate(${x + BOX.width - 14} ${y + BOX.height})`,
      onclick: onToggle,
      onkeydown: (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onToggle();
      },
    },
    svg('circle', { r: 13, fill: '#ffffff', stroke: '#13204a', 'stroke-width': 3 }),
    svg(
      'text',
      {
        class: 'tree-sign',
        y: 6,
        fill: '#13204a',
        'text-anchor': 'middle',
        'font-size': 18,
        'font-weight': 700,
      },
      isCollapsed ? '+' : '−',
    ),
  );
}

/** The lines, and the colour each child got from their parents. */
function drawLines(graph, nodes) {
  const lines = [];
  const colours = new Map();
  const byParents = new Map();
  const line = (d, colour, people) =>
    lines.push({
      draw: svg('path', {
        class: 'tree-line',
        d,
        fill: 'none',
        stroke: colour,
        'stroke-width': 6,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        pathLength: 1,
        'data-people': people.join(' '),
      }),
    });
  const middle = (id) => nodes.get(id).x + BOX.width / 2;
  for (const [id, { y }] of nodes) {
    for (const spouse of graph.spouses.get(id)) {
      if (!nodes.has(spouse) || spouse < id) continue;
      // Drawn behind the boxes, so only the part between them is visible.
      const height = y + BOX.height / 2;
      line(`M${middle(id)} ${height}H${middle(spouse)}`, '#8b98bd', [id, spouse]);
    }
  }
  for (const [id, { y }] of nodes) {
    const parents = graph.parents.get(id).filter((parent) => nodes.has(parent));
    if (parents.length === 0) continue;
    const key = parents.toSorted().join();
    if (!byParents.has(key)) byParents.set(key, COLOURS[byParents.size % COLOURS.length]);
    const colour = byParents.get(key);
    colours.set(id, colour);
    const couple = parents.length === 2 && graph.spouses.get(parents[0]).includes(parents[1]);
    const starts = couple
      ? [{ x: (middle(parents[0]) + middle(parents[1])) / 2, from: parents[0] }]
      : parents.map((parent) => ({ x: middle(parent), from: parent }));
    for (const { x, from } of starts) {
      const start = nodes.get(from).y + BOX.height / 2;
      line(track(x, start, middle(id), y), colour, [id, ...parents]);
    }
  }
  return { lines, colours };
}

/** Down, across and down again, with round corners like a railway. */
function track(x, y, toX, toY) {
  const bend = toY - 34;
  const side = Math.sign(toX - x);
  const corner = Math.min(CORNER, Math.abs(toX - x) / 2);
  if (corner < 1) return `M${x} ${y}V${toY}`;
  return (
    `M${x} ${y}V${bend - corner}Q${x} ${bend} ${x + side * corner} ${bend}` +
    `H${toX - side * corner}Q${toX} ${bend} ${toX} ${bend + corner}V${toY}`
  );
}
