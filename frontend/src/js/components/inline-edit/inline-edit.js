import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';

/**
 * Shows a short text with a pencil, and becomes a field when that is pressed. `label` says
 * what it is, `onSave(text)` may throw an error, whose message is shown below the field.
 */
export function inlineEdit({ label, value, empty, maxlength, onSave }) {
  const box = el('div', { class: 'inline-edit' });
  const show = () => {
    const pencil = el(
      'button',
      { type: 'button', class: 'plain', 'aria-label': `Change ${label}`, onclick: edit },
      icon('edit'),
    );
    box.replaceChildren(
      value ? el('span', {}, value) : el('span', { class: 'muted' }, empty),
      pencil,
    );
    return pencil;
  };
  const cancel = () => show().focus();

  function edit() {
    const input = el('input', { 'aria-label': label, maxlength, value: value ?? '' });
    const error = el('p', { class: 'field-error', role: 'alert' });
    const save = el('button', { type: 'submit' }, 'Save');
    const editor = el(
      'form',
      {
        onsubmit: async (event) => {
          event.preventDefault();
          save.disabled = true;
          try {
            await onSave(input.value.trim());
          } catch (problem) {
            error.textContent = Object.values(problem.fields ?? {})[0] ?? problem.message;
            save.disabled = false;
          }
        },
        onkeydown: (event) => event.key === 'Escape' && cancel(),
      },
      el('div', { class: 'field' }, input, error),
      el(
        'div',
        { class: 'actions' },
        save,
        el('button', { type: 'button', class: 'secondary', onclick: cancel }, 'Cancel'),
      ),
    );
    box.replaceChildren(editor);
    input.focus();
  }
  show();
  return box;
}
