import { svg } from '../../utils/dom.js';
import { initials, tintOf } from '../../utils/person.js';
import { hiddenPeople, kinship } from '../../utils/tree-graph.js';
import { BOX, layoutTree } from '../../utils/tree-layout.js';

const PADDING = 24;
const MAX_NAME = 17;
const FACE = { x: 38, y: 37, radius: 23 };
const TEXT_X = 72;
const CORNER = 8;
/** The light colours of the tint- classes, for exports. */
const TINTS = ['#dfe5ec', '#dde8e2', '#e9e4da', '#e4e1ea', '#ece0dc', '#dbe6e8'];
const shorten = (text) => (text.length > MAX_NAME ? `${text.slice(0, MAX_NAME - 1)}…` : text);

/**
 * Draws the tree as an SVG element. Attributes hold light colours, which exports use;
 * on screen the stylesheet replaces them. `photos` holds a data URL per person.
 */
export function drawTree({ graph, focus, collapsed, zoom, photos, onToggle }) {
  const { nodes, width, height } = layoutTree(graph, hiddenPeople(graph, collapsed));
  const names = focus ? kinship(graph, focus) : new Map();
  const lines = drawLines(graph, nodes);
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
      'font-family': 'Geist, system-ui, sans-serif',
      'aria-label': 'Family tree',
    },
    svg('clipPath', { id: 'tree-face' }, svg('circle', { cx: FACE.x, cy: FACE.y, r: FACE.radius })),
    ...lines,
    ...[...nodes].map(([id, position]) =>
      personBox(graph.people.get(id), position, names.get(id), {
        isFocus: id === focus,
        photo: photos.get(id),
      }),
    ),
    ...[...nodes]
      .filter(([id]) => graph.children.get(id).length > 0)
      .map(([id, position]) =>
        toggle(graph.people.get(id), position, collapsed.has(id), () => onToggle(id)),
      ),
  );
}

function personBox(person, { x, y }, relation, { isFocus, photo }) {
  const years = [person.dateOfBirth, person.dateOfDeath].map((date) => date?.slice(0, 4));
  const life = years[1] ? `${years[0] ?? '?'} – ${years[1]}` : years[0] ? `Born ${years[0]}` : '';
  const lines = [
    [shorten(person.nickname ?? person.fullName), 'tree-name', 14, '#1d232b', 600],
    [shorten(relation ?? ''), 'tree-detail', 12, '#5c6470', 400],
    [life, 'tree-detail', 12, '#5c6470', 400],
  ].filter(([text]) => text);
  // Centred, however many lines there are.
  const first = BOX.height / 2 - (lines.length - 1) * 8.5 + 4.5;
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
    svg('rect', {
      class: 'tree-box',
      width: BOX.width,
      height: BOX.height,
      rx: 10,
      fill: isFocus ? '#f1f5f9' : '#ffffff',
      stroke: isFocus ? '#2a5785' : '#d3d1c9',
      'stroke-width': isFocus ? 2 : 1,
    }),
    ...face(person, photo),
    ...lines.map(([text, className, size, fill, weight], index) =>
      svg(
        'text',
        {
          x: TEXT_X,
          y: first + index * 17,
          class: className,
          fill,
          'font-size': size,
          'font-weight': weight,
        },
        text,
      ),
    ),
  );
}

/** A round photo, or coloured initials. */
function face(person, photo) {
  const center = { cx: FACE.x, cy: FACE.y, r: FACE.radius };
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
        y: center.cy + 5,
        class: 'tree-name tree-initials',
        fill: '#1d232b',
        'font-size': 14,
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
      transform: `translate(${x + BOX.width - 20} ${y + BOX.height})`,
      onclick: onToggle,
      onkeydown: (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onToggle();
      },
    },
    // Easier to press than the circle alone.
    svg('rect', { x: -16, y: -16, width: 32, height: 32, fill: 'transparent' }),
    svg('circle', { r: 9, fill: '#ffffff', stroke: '#b9bcc0' }),
    svg(
      'text',
      {
        class: 'tree-sign',
        y: 4.5,
        fill: '#1d232b',
        'text-anchor': 'middle',
        'font-size': 13,
        'font-weight': 500,
      },
      isCollapsed ? '+' : '−',
    ),
  );
}

function drawLines(graph, nodes) {
  const middle = (id) => nodes.get(id).x + BOX.width / 2;
  const line = (d, people) =>
    svg('path', {
      class: 'tree-line',
      d,
      fill: 'none',
      stroke: '#b9bcc0',
      'stroke-width': 1.5,
      'data-people': people.join(' '),
    });
  const lines = [];
  for (const [id, { y }] of nodes) {
    for (const spouse of graph.spouses.get(id)) {
      if (!nodes.has(spouse) || spouse < id) continue;
      // Drawn behind the boxes, so only the part between them is visible.
      const height = y + BOX.height / 2;
      lines.push(line(`M${middle(id)} ${height}H${middle(spouse)}`, [id, spouse]));
    }
    const parents = graph.parents.get(id).filter((parent) => nodes.has(parent));
    if (parents.length === 0) continue;
    const couple = parents.length === 2 && graph.spouses.get(parents[0]).includes(parents[1]);
    const starts = couple
      ? [{ x: (middle(parents[0]) + middle(parents[1])) / 2, from: parents[0] }]
      : parents.map((parent) => ({ x: middle(parent), from: parent }));
    for (const { x, from } of starts) {
      const start = nodes.get(from).y + BOX.height / 2;
      lines.push(line(elbow(x, start, middle(id), y), [id, ...parents]));
    }
  }
  return lines;
}

/** Down, across and down again, with slightly round corners. */
function elbow(x, y, toX, toY) {
  const bend = toY - 30;
  const side = Math.sign(toX - x);
  const corner = Math.min(CORNER, Math.abs(toX - x) / 2);
  if (corner < 1) return `M${x} ${y}V${toY}`;
  return (
    `M${x} ${y}V${bend - corner}Q${x} ${bend} ${x + side * corner} ${bend}` +
    `H${toX - side * corner}Q${toX} ${bend} ${toX} ${bend + corner}V${toY}`
  );
}
