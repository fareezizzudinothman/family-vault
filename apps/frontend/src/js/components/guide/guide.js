import { findGuide } from '../../core/guides.js';
import { el } from '../../utils/dom.js';
import { openDrawer } from '../drawer/drawer.js';
import { icon } from '../icons.js';

/** The button that explains the page. `where()` returns the current { path, permissions }. */
export const guideButton = (where) =>
  el(
    'button',
    {
      type: 'button',
      class: 'secondary tool',
      'aria-label': 'Guide',
      'aria-haspopup': 'dialog',
      onclick: () => {
        const { path, permissions } = where();
        const { title, intro, topics } = findGuide(path, permissions);
        openDrawer({
          title: `Guide: ${title}`,
          content: el(
            'div',
            { class: 'guide' },
            ...(intro ? [el('p', { class: 'lead' }, intro)] : []),
            ...topics.map(topic),
            ...(topics.length ? [] : [el('p', {}, 'You can look at everything here.')]),
          ),
        });
      },
    },
    icon('info'),
    el('span', {}, 'Guide'),
  );

const topic = ({ title, text, steps }) =>
  el(
    'section',
    {},
    el('h3', {}, title),
    text
      ? el('p', {}, ...marked(text))
      : el('ol', {}, ...steps.map((step) => el('li', {}, ...marked(step)))),
  );

/** Names of buttons, which are in double quotes, stand out. */
const marked = (text) =>
  text.split('"').map((part, index) => (index % 2 ? el('strong', {}, part) : part));
