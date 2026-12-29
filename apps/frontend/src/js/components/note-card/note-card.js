import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';
import { countTasks, plainText } from '../rich-text/parse.js';

const EXCERPT = 220;

/** A note in a list. `chips` are words such as its kind, `foot` is a line at the bottom. */
export function noteCard({ href, title, body, chips, foot, pinned, favourite }) {
  const text = plainText(body);
  const { all, done } = countTasks(body);
  const mark = (name, label) =>
    el('span', { class: 'note-mark', role: 'img', 'aria-label': label, title: label }, icon(name));
  return el(
    'li',
    { class: 'note' },
    el(
      'div',
      { class: 'note-head' },
      el('h3', {}, el('a', { href }, title)),
      ...(pinned ? [mark('pin', 'Pinned')] : []),
      ...(favourite ? [mark('star', 'Favourite')] : []),
    ),
    ...(text
      ? [
          el(
            'p',
            { class: 'note-text' },
            text.length > EXCERPT ? `${text.slice(0, EXCERPT)}…` : text,
          ),
        ]
      : []),
    el(
      'div',
      { class: 'note-foot' },
      el(
        'p',
        { class: 'chips' },
        ...chips.map((chip) => el('span', { class: 'chip' }, chip)),
        ...(all ? [el('span', { class: 'chip' }, `${done} of ${all} done`)] : []),
      ),
      el('span', { class: 'muted' }, foot),
    ),
  );
}
export const noteList = (notes) => el('ul', { class: 'notes' }, ...notes.map(noteCard));
