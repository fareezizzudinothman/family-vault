import { el } from '../../utils/dom.js';

/** Links between the parts of one page. `items`: [{ href, label, current }]. */
export const tabs = (name, items) =>
  el(
    'nav',
    { class: 'tabs', 'aria-label': name },
    ...items.map(({ href, label, current }) =>
      el('a', { href, 'aria-current': current ? 'page' : null }, label),
    ),
  );
