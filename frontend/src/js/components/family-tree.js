import { svg } from '../utils/dom.js';
import { initials, tintOf } from '../utils/person.js';
import { hiddenPeople, kinship } from '../utils/tree-graph.js';
import { BOX, layoutTree } from '../utils/tree-layout.js';

const PADDING = 24;
const MAX_NAME = 21;
const FACE = { y: 44, radius: 32 };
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
      'font-family': 'system-ui, sans-serif',
      'aria-label': 'Family tree',
    },
    svg(
      'clipPath',
      { id: 'tree-face' },
      svg('circle', { cx: BOX.width / 2, cy: FACE.y, r: FACE.radius }),
    ),
    ...lines(graph, nodes),
    ...[...nodes].map(([id, position]) =>
      personBox(graph.people.get(id), position, names.get(id), id === focus, photos.get(id)),
    ),
    ...[...nodes]
      .filter(([id]) => graph.children.get(id).length > 0)
      .map(([id, position]) =>
        toggle(graph.people.get(id), position, collapsed.has(id), () => onToggle(id)),
      ),
  );
}

function personBox(person, { x, y }, relation, isFocus, photo) {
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
      class: isFocus ? 'tree-focus' : undefined,
      opacity: person.archived ? 0.6 : undefined,
    },
    svg('title', {}, person.fullName),
    svg('rect', {
      class: 'tree-box',
      width: BOX.width,
      height: BOX.height,
      rx: 10,
      fill: '#f5f7f6',
      stroke: isFocus ? '#1f5f5b' : '#55635f',
      'stroke-width': isFocus ? 3 : 1,
    }),
    ...face(person, photo),
    text(shorten(person.nickname ?? person.fullName), 98, 'tree-name', 15, '#1b2422', 600),
    text(life, 116, 'tree-detail', 12, '#55635f'),
    text(shorten(relation ?? ''), 132, 'tree-detail', 12, '#55635f'),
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
        y: center.cy + 8,
        class: 'tree-name',
        fill: '#1b2422',
        'font-size': 22,
        'font-weight': 600,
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
    svg('circle', { r: 13, fill: '#ffffff', stroke: '#1f5f5b', 'stroke-width': 2 }),
    svg(
      'text',
      { class: 'tree-sign', y: 6, 'text-anchor': 'middle', 'font-size': 18, 'font-weight': 700 },
      isCollapsed ? '+' : '−',
    ),
  );
}

function lines(graph, nodes) {
  const line = (d) =>
    svg('path', { class: 'tree-line', d, fill: 'none', stroke: '#55635f', 'stroke-width': 1.5 });
  const middle = (id) => nodes.get(id).x + BOX.width / 2;
  const result = [];
  for (const [id, { y }] of nodes) {
    for (const spouse of graph.spouses.get(id)) {
      if (!nodes.has(spouse) || spouse < id) continue;
      // Drawn behind the boxes, so only the part between them is visible.
      const height = y + BOX.height / 2;
      result.push(line(`M${middle(id)} ${height}H${middle(spouse)}`));
    }
    const parents = graph.parents.get(id).filter((parent) => nodes.has(parent));
    const couple = parents.length === 2 && graph.spouses.get(parents[0]).includes(parents[1]);
    const starts = couple
      ? [{ x: (middle(parents[0]) + middle(parents[1])) / 2, y: nodes.get(parents[0]).y }]
      : parents.map((parent) => ({ x: middle(parent), y: nodes.get(parent).y }));
    for (const start of starts) {
      const from = start.y + BOX.height / 2;
      const bend = y - 26;
      result.push(line(`M${start.x} ${from}V${bend}H${middle(id)}V${y}`));
    }
  }
  return result;
}
