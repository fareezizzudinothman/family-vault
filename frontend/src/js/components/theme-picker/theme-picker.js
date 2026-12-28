import { chooseTheme, COLOURS, currentTheme, MODES } from '../../core/theme.js';
import { el } from '../../utils/dom.js';
import { popover } from '../dropdown/popover.js';
import { icon } from '../icons.js';

/** The button for the colours of the app. A choice shows at once and is kept in this browser. */
export function themePicker() {
  const group = (legend, name, options, sample) =>
    el(
      'fieldset',
      { class: `theme-group theme-${name}` },
      el('legend', {}, legend),
      ...options.map(([value, label]) => {
        const input = el('input', {
          type: 'radio',
          name: `theme-${name}`,
          value,
          onchange: () => chooseTheme({ [name]: value }),
        });
        input.checked = currentTheme()[name] === value;
        return el('label', {}, input, ...(sample ? [sample(value)] : []), label);
      }),
    );
  // Each sample takes the colours of its own theme.
  const sample = (value) =>
    el('span', { class: 'theme-sample', 'data-theme': value, 'aria-hidden': 'true' });
  const toggle = el(
    'button',
    { type: 'button', class: 'secondary theme-toggle', 'aria-label': 'Theme' },
    icon('palette'),
    el('span', {}, 'Theme'),
  );
  const panel = el(
    'div',
    { class: 'dropdown-list theme-panel', role: 'group', 'aria-label': 'Theme' },
    group('Colour', 'colour', COLOURS, sample),
    group('Brightness', 'mode', MODES),
    el('p', { class: 'muted' }, 'Kept on this device only.'),
  );
  return popover(toggle, panel).element;
}
