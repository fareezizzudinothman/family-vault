import { el, svg } from '../../utils/dom.js';

const WIDTH = 600;
const HEIGHT = 260;
const EDGE = { left: 44, right: 16, top: 16, bottom: 30 };

/** Round steps (1, 2 or 5 times a power of ten) that cover the range with about `count` lines. */
export function niceTicks(min, max, count = 4) {
  const span = max - min || Math.abs(max) * 0.2 || 1;
  const rough = span / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((value) => value >= rough);
  const first = Math.floor(min / step);
  const last = Math.max(Math.ceil(max / step), first + 1);
  return Array.from({ length: last - first + 1 }, (_, index) =>
    Number(((first + index) * step).toPrecision(12)),
  );
}

/** Every month, or every 3, 6 or 12 months. */
export function monthTicks(max) {
  const step = [1, 3, 6].find((size) => max / size <= 6) ?? 12;
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) + 1 }, (_, i) => i * step);
}

/**
 * One line over time. `points`: [{ x, y, label }] ordered by x; `label` describes the point
 * in full. `formatY` writes the values beside the lines. The values must also be listed on the page, for people who cannot see the chart.
 */
export function lineChart({ title, points, xTitle, inMonths = false, formatY = String }) {
  const longest = Math.max(...points.map(({ x }) => x));
  const xTicks = inMonths ? monthTicks(longest) : niceTicks(0, longest, 5);
  const values = points.map(({ y }) => y);
  const yTicks = niceTicks(Math.min(...values), Math.max(...values));
  const [xMax, yMin, yMax] = [xTicks.at(-1), yTicks[0], yTicks.at(-1)];
  // On phones the text is larger compared to the chart, about 14 units for a character.
  const left = Math.max(EDGE.left, 14 * Math.max(...yTicks.map((y) => formatY(y).length)) + 12);
  const toX = (x) => left + (x / xMax) * (WIDTH - left - EDGE.right);
  const toY = (y) =>
    HEIGHT - EDGE.bottom - ((y - yMin) / (yMax - yMin)) * (HEIGHT - EDGE.top - EDGE.bottom);

  const readout = el('p', { class: 'chart-readout', role: 'status' }, points.at(-1).label);
  const guide = svg('line', { class: 'chart-guide', y1: EDGE.top, y2: HEIGHT - EDGE.bottom });
  const dots = points.map(({ x, y }) =>
    svg('circle', { class: 'chart-dot', cx: toX(x), cy: toY(y), r: 4 }),
  );
  let shown = points.length - 1;

  function show(index) {
    dots[shown].setAttribute('r', '4');
    shown = index;
    dots[shown].setAttribute('r', '7');
    const x = toX(points[index].x);
    guide.setAttribute('x1', x);
    guide.setAttribute('x2', x);
    readout.textContent = points[index].label;
  }
  function follow(event) {
    const box = chart.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * WIDTH;
    const distances = points.map((point) => Math.abs(toX(point.x) - x));
    show(distances.indexOf(Math.min(...distances)));
  }
  function step(event) {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    show(Math.min(points.length - 1, Math.max(0, shown + move)));
  }

  const chart = svg(
    'svg',
    {
      class: 'chart',
      viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
      role: 'img',
      tabindex: '0',
      'aria-label': `${title}. ${points.length} values. Use the arrow keys to read them.`,
      onpointermove: follow,
      onpointerdown: follow,
      onkeydown: step,
    },
    ...yTicks.flatMap((tick) => [
      svg('line', {
        class: 'chart-grid',
        x1: left,
        x2: WIDTH - EDGE.right,
        y1: toY(tick),
        y2: toY(tick),
      }),
      svg('text', { x: left - 8, y: toY(tick) + 4, 'text-anchor': 'end' }, formatY(tick)),
    ]),
    ...xTicks.map((tick) =>
      svg('text', { x: toX(tick), y: HEIGHT - 10, 'text-anchor': 'middle' }, String(tick)),
    ),
    guide,
    svg('polyline', {
      class: 'chart-line',
      // Lets animations.css draw the line without knowing its length.
      pathLength: 1,
      points: points.map(({ x, y }) => `${toX(x)},${toY(y)}`).join(' '),
    }),
    ...dots,
  );
  show(shown);
  return el(
    'figure',
    { class: 'chart-figure' },
    el('figcaption', {}, el('strong', {}, title), el('span', { class: 'muted' }, ` by ${xTitle}`)),
    readout,
    chart,
  );
}
