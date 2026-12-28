import { el, svg } from '../../utils/dom.js';
import { houseScene, timeOfDay } from '../animations/house-scene.js';

const LINES = ['family', 'photos', 'documents', 'tree', 'children', 'insurance'];

/** The page before logging in: the house with all lines leading to it, and `content`. */
export const gate = (...content) =>
  el(
    'div',
    { class: 'gate' },
    el(
      'div',
      { class: `gate-art sky-${timeOfDay()}`, 'aria-hidden': 'true' },
      houseScene(),
      svg(
        'svg',
        { class: 'gate-lines', viewBox: '0 0 420 60', preserveAspectRatio: 'xMaxYMin slice' },
        ...LINES.map((tone, index) =>
          svg('path', {
            class: `gate-line tone-${tone}`,
            pathLength: 1,
            d: `M-900 ${8 + index * 7}H${270 + index * 7}L${276 + index * 7} ${2 + index * 7}V-26`,
          }),
        ),
      ),
    ),
    el('div', { class: 'gate-form' }, ...content),
  );
