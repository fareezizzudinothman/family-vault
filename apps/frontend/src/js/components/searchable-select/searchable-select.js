import { el } from '../../utils/dom.js';

const MOST_SHOWN = 60;
let nextId = 0;

/**
 * Turns a select with many options into a field that searches them. The select stays in the
 * form, hidden, and keeps holding the value. Its label then belongs to the new field.
 */
export function makeSearchable(select) {
  const listId = `options-${++nextId}`;
  const options = [...select.options].map(({ value, text }) => ({ value, text }));
  const chosen = () => select.selectedOptions[0]?.text ?? '';
  let found = [];
  let active = -1;

  const list = el('ul', { id: listId, role: 'listbox', class: 'search-select-list' });
  const input = el('input', {
    id: select.id,
    role: 'combobox',
    autocomplete: 'off',
    'aria-autocomplete': 'list',
    'aria-expanded': 'false',
    'aria-controls': listId,
    'aria-describedby': select.getAttribute('aria-describedby'),
    onfocus: () => input.select(),
    onclick: () => open(''),
    oninput: () => open(input.value),
    onblur: close,
    onkeydown: onKey,
  });
  list.hidden = true;
  select.removeAttribute('id');
  select.hidden = true;
  // A form points at the field with a mistake, and that is now this one.
  select.focus = () => input.focus();
  select.searchField = input;
  select.before(el('div', { class: 'search-select' }, input, list));
  input.value = chosen();

  function open(text) {
    const wanted = text.trim().toLowerCase();
    // "kuala lumpur" also finds "Asia/Kuala_Lumpur".
    const plain = (value) => value.toLowerCase().replaceAll('_', ' ');
    found = options.filter((option) => plain(option.text).includes(plain(wanted)));
    const shown = found.slice(0, MOST_SHOWN);
    list.replaceChildren(
      ...shown.map((option, index) =>
        el(
          'li',
          {
            id: `${listId}-${index}`,
            role: 'option',
            // Before the field loses the focus, which would close the list.
            onpointerdown: (event) => {
              event.preventDefault();
              choose(option);
            },
          },
          option.text,
        ),
      ),
      ...(shown.length ? [] : [el('li', { class: 'muted' }, 'Nothing found.')]),
    );
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    const current = shown.findIndex(({ value }) => value === select.value);
    mark(wanted ? 0 : Math.max(0, current));
  }

  function mark(index) {
    active = Math.min(Math.max(index, 0), Math.min(found.length, MOST_SHOWN) - 1);
    [...list.children].forEach((item, position) => {
      if (item.role === 'option') item.setAttribute('aria-selected', String(position === active));
    });
    const item = list.children[active];
    if (active < 0) return input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-activedescendant', item.id);
    item.scrollIntoView({ block: 'nearest' });
  }

  function choose(option) {
    select.value = option.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    close();
  }

  /** Text that was typed but not chosen does not count. */
  function close() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    input.value = chosen();
  }

  function onKey(event) {
    const { key } = event;
    if (list.hidden) {
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        event.preventDefault();
        open('');
      }
      return;
    }
    if (key === 'ArrowDown') mark(active + 1);
    else if (key === 'ArrowUp') mark(active - 1);
    else if (key === 'Enter' && active >= 0) choose(found[active]);
    else if (key === 'Escape') close();
    else return;
    // Otherwise Enter would send the form and Escape close the drawer.
    event.preventDefault();
    event.stopPropagation();
  }
}
