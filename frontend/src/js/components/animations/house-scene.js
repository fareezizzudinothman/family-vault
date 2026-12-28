import { settings } from '../../core/settings.js';
import { svg } from '../../utils/dom.js';

const hourNow = () =>
  Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: settings.timezone,
    }).format(new Date()),
  );

/** Which sky to show: `dawn`, `day`, `dusk` or `night`. */
export function timeOfDay(hour = hourNow()) {
  if (hour >= 5 && hour < 9) return 'dawn';
  if (hour >= 9 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}

const STARS = [
  [-420, 40, 1.2],
  [-300, 96, 1],
  [-190, 34, 1.5],
  [-70, 70, 1.1],
  [40, 30, 1.4],
  [92, 58, 1],
  [140, 22, 1.6],
  [186, 50, 1],
  [226, 20, 1.2],
  [300, 62, 1.1],
  [385, 26, 1.3],
];
const cloud = (className, x, y) =>
  svg('path', {
    class: `scene-cloud ${className}`,
    d: `M${x} ${y}h52a11 11 0 0 0 0-22 9 9 0 0 0-4 1 17 17 0 0 0-32-3 12.5 12.5 0 0 0-16 24z`,
  });
const tree = (x, height) =>
  svg(
    'g',
    { class: 'scene-tree' },
    svg('path', { class: 'scene-trunk', d: `M${x} 172v-${height * 0.5}` }),
    svg('ellipse', {
      class: 'scene-leaves',
      cx: x,
      cy: 172 - height * 0.75,
      rx: height * 0.3,
      ry: height * 0.42,
    }),
  );

/**
 * The family's house, always completely visible at the bottom right. The hills go on far to
 * the left of the drawing, to fill wide screens. Colours come from the time of day on the element around it.
 */
export function houseScene() {
  return svg(
    'svg',
    {
      class: 'scene',
      viewBox: '0 0 420 200',
      preserveAspectRatio: 'xMaxYMax meet',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    svg('g', { class: 'scene-stars' }, ...STARS.map(([cx, cy, r]) => svg('circle', { cx, cy, r }))),
    svg('circle', { class: 'scene-sun', cx: 352, cy: 52, r: 21 }),
    cloud('scene-cloud-near', 214, 58),
    cloud('scene-cloud-far', 96, 88),
    svg('path', {
      class: 'scene-hill-far',
      d: 'M-1200 150c300-40 520 40 760 6s300 40 440 20c60-40 130-44 200-18s150 10 220-20v62h-1620z',
    }),
    svg('path', {
      class: 'scene-hill',
      d: 'M-1200 180c420-34 820 40 1200 10 90-28 190-30 280-20 60 6 100 2 140-6v36h-1620z',
    }),
    tree(226, 62),
    tree(388, 50),
    svg('path', { class: 'scene-chimney', d: 'M332 98h12v24h-12z' }),
    svg('path', { class: 'scene-wall', d: 'M262 126h88v48h-88z' }),
    svg('path', { class: 'scene-roof', d: 'M250 130 306 88l56 42z' }),
    svg('path', { class: 'scene-window', d: 'M272 138h16v15h-16zM324 138h16v15h-16z' }),
    svg('path', { class: 'scene-window', d: 'M306 104a6 6 0 1 1 0 12 6 6 0 0 1 0-12z' }),
    svg('path', { class: 'scene-door', d: 'M298 174v-24a8 8 0 0 1 16 0v24z' }),
  );
}
