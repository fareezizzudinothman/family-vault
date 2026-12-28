import { el, svg } from '../../utils/dom.js';
import { prefersStill } from '../animations/motion.js';
import { icon } from '../icons.js';

const WIDE = matchMedia('(width >= 48rem)');

/**
 * All sections as a map: each is a line of its own that starts at home. `stops`:
 * [{ href, label, detail, tone, icon }]. Phones get an upright map.
 */
export function routeMap(stops) {
  const holder = el('nav', { class: 'map-holder', 'aria-label': 'Route map' });
  const draw = () => holder.replaceChildren((WIDE.matches ? wideMap : tallMap)(stops));
  const redraw = () => {
    // Stops by itself when the page is left.
    if (holder.isConnected) draw();
    else WIDE.removeEventListener('change', redraw);
  };
  WIDE.addEventListener('change', redraw);
  draw();
  return holder;
}

function wideMap(stops) {
  const [height, middle, gap, home] = [330, 160, 12, 56];
  const width = 1080;
  const step = (width - 390) / Math.max(1, stops.length - 1);
  // Lines leave the bundle at its edges, by turns above and below, so they never cross.
  const above = stops.filter((_, index) => index % 2 === 0);
  const below = stops.filter((_, index) => index % 2 === 1);
  const bundle = [...above, ...below.toReversed()];
  const top = middle - ((stops.length - 1) * gap) / 2;
  const lines = stops.map((stop, index) => {
    const from = top + bundle.indexOf(stop) * gap;
    const x = 230 + index * step;
    const y = index % 2 === 0 ? 54 : 270;
    const bend = x - 44;
    return { stop, x, y, d: `M${home} ${from}H${bend - Math.abs(y - from)}L${bend} ${y}H${x}` };
  });
  return map({ width, height, lines, home: { x: home, y: middle, length: stops.length * gap } });
}

function tallMap(stops) {
  const [width, row, gap, left] = [350, 68, 10, 26];
  const lines = stops.map((stop, index) => {
    // The line at the right leaves first.
    const from = left + (stops.length - 1 - index) * gap;
    const y = 92 + index * row;
    return { stop, x: 138, y, d: `M${from} 28V${y - 22}L${from + 22} ${y}H138` };
  });
  const length = stops.length * gap;
  const home = { x: left + length / 2 - gap / 2, y: 28, length, flat: true };
  return map({ width, height: 92 + stops.length * row - 26, lines, home });
}

function map({ width, height, lines, home }) {
  const size = home.length + 26;
  return svg(
    'svg',
    { class: 'map', viewBox: `0 0 ${width} ${height}` },
    ...lines.map(({ stop, x, y, d }, index) =>
      svg(
        'a',
        { class: `map-stop tone-${stop.tone}`, href: stop.href },
        svg('path', { class: 'map-line', d, pathLength: 1 }),
        ...(prefersStill() ? [] : [train(d, index)]),
        // The space around the drawing can be pressed too.
        svg('rect', { class: 'map-area', x: x - 30, y: y - 32, width: 200, height: 64, rx: 32 }),
        svg('circle', { class: 'map-ring', cx: x, cy: y, r: 23 }),
        symbol(stop.icon, x, y),
        svg('text', { class: 'map-label', x: x + 34, y: stop.detail ? y - 2 : y + 7 }, stop.label),
        ...(stop.detail
          ? [svg('text', { class: 'map-detail', x: x + 34, y: y + 19 }, stop.detail)]
          : []),
      ),
    ),
    svg('rect', {
      class: 'map-home',
      x: home.x - (home.flat ? size / 2 : 21),
      y: home.y - (home.flat ? 21 : size / 2),
      width: home.flat ? size : 42,
      height: home.flat ? 42 : size,
      rx: 21,
    }),
    symbol('home', home.x, home.y, 'map-home-icon'),
  );
}

function symbol(name, x, y, className = 'map-icon') {
  const drawing = icon(name);
  drawing.setAttribute('class', `icon ${className}`);
  for (const [key, value] of Object.entries({ x: x - 12, y: y - 12, width: 24, height: 24 })) {
    drawing.setAttribute(key, value);
  }
  return drawing;
}

/** Drives to the stop, waits, and comes back. Each line has its own timetable. */
const train = (path, index) =>
  svg(
    'rect',
    { class: 'map-train', x: -13, y: -5, width: 26, height: 10, rx: 5, 'aria-hidden': 'true' },
    svg('animateMotion', {
      path,
      rotate: 'auto',
      dur: `${11 + index * 1.7}s`,
      begin: `${-1 - index * 1.3}s`,
      repeatCount: 'indefinite',
      calcMode: 'spline',
      keyPoints: '0;1;1;0;0',
      keyTimes: '0;0.4;0.5;0.9;1',
      keySplines: '.45 0 .3 1;0 0 1 1;.45 0 .3 1;0 0 1 1',
    }),
  );
