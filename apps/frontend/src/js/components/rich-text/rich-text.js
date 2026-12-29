import { el } from '../../utils/dom.js';
import { applyFormat, continueList, parseText } from './parse.js';

/** Elements are built one by one and text is only ever text, so a note cannot contain code. */
const inline = (content) =>
  content.map(({ type, text, href, content: inner }) => {
    if (type === 'bold') return el('strong', {}, ...inline(inner));
    if (type === 'italic') return el('em', {}, ...inline(inner));
    if (type === 'link') {
      return el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
    }
    return text;
  });

/**
 * Shows a text with its marks. With `onTask(line, done)` tasks can be ticked; it may be
 * refused by throwing.
 */
export function richText(text, { onTask } = {}) {
  const task = ({ line, done, content }) => {
    const box = el('input', { type: 'checkbox', disabled: onTask ? null : '' });
    box.checked = done;
    box.addEventListener('change', () => onTask(line, box.checked));
    return el('li', {}, el('label', {}, box, el('span', {}, ...inline(content))));
  };
  const items = (list) => list.map(({ content }) => el('li', {}, ...inline(content)));
  const draw = {
    // The page has a heading above these already.
    heading: ({ level, content }) => el(level === 1 ? 'h3' : 'h4', {}, ...inline(content)),
    bullet: (block) => el('ul', {}, ...items(block.items)),
    number: (block) => el('ol', {}, ...items(block.items)),
    task: (block) => el('ul', { class: 'tasks' }, ...block.items.map(task)),
    quote: (block) => el('blockquote', {}, ...lines(block.items)),
    paragraph: (block) => el('p', {}, ...lines(block.items)),
  };
  return el(
    'div',
    { class: 'rich-text' },
    ...parseText(text).map((block) => draw[block.type](block)),
  );
}
const lines = (items) =>
  items.flatMap(({ content }, index) => [...(index ? [el('br')] : []), ...inline(content)]);

const TOOLS = [
  ['bold', 'Bold'],
  ['italic', 'Italic'],
  ['heading', 'Heading'],
  ['list', 'List'],
  ['numbers', 'Numbers'],
  ['tasks', 'Checklist'],
];

/** Adds buttons above a text area and shows below it how the text will look. */
export function richTextField(area) {
  const preview = el('div', { class: 'rich-preview' });
  const put = ({ text, start, end }) => {
    area.value = text;
    area.focus();
    area.setSelectionRange(start, end);
    show();
  };
  const show = () => {
    preview.hidden = !area.value.trim();
    preview.replaceChildren(el('p', { class: 'muted' }, 'How it will look'), richText(area.value));
  };
  const tools = el(
    'div',
    { class: 'rich-tools', role: 'group', 'aria-label': 'Format the text' },
    ...TOOLS.map(([action, label]) =>
      el(
        'button',
        {
          type: 'button',
          class: 'secondary',
          onclick: () =>
            put(applyFormat(area.value, area.selectionStart, area.selectionEnd, action)),
        },
        label,
      ),
    ),
  );
  area.addEventListener('input', show);
  area.addEventListener('keydown', (event) => {
    // Not while a word is still being composed on the keyboard.
    if (event.key !== 'Enter' || event.isComposing || event.shiftKey) return;
    if (area.selectionStart !== area.selectionEnd) return;
    const next = continueList(area.value, area.selectionStart);
    if (!next) return;
    event.preventDefault();
    put(next);
  });
  area.before(tools);
  // Inside the field, so it stays with it in a form with steps.
  area.closest('.field').append(preview);
  show();
}
