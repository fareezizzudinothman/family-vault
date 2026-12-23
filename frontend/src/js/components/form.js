import { el } from '../utils/dom.js';

let nextId = 0;

/**
 * Builds a form with labels, error messages and a submit button.
 * `fields`: [{ name, label, hint, options, ...input attributes }]. `options` is a list of
 * [value, text] pairs and makes the field a select. `onSubmit(values)` may throw an
 * ApiError; its field messages appear under the inputs and others above the button.
 */
export function form({ fields, submitLabel, onSubmit }) {
  const inputs = new Map();
  const formError = el('p', { class: 'form-error', role: 'alert' });
  const button = el('button', { type: 'submit' }, submitLabel);

  const rows = fields.map(({ name, label, hint, options, ...attributes }) => {
    const id = `field-${++nextId}`;
    const input = el(
      options ? 'select' : 'input',
      {
        id,
        name,
        required: '',
        'aria-describedby': `${id}-hint ${id}-error`,
        ...attributes,
      },
      ...(options ?? []).map(([value, text]) => el('option', { value }, text)),
    );
    const error = el('p', { class: 'field-error', id: `${id}-error` });
    inputs.set(name, { input, error });
    return el(
      'div',
      { class: 'field' },
      el('label', { for: id }, label),
      input,
      el('p', { class: 'field-hint', id: `${id}-hint` }, hint ?? ''),
      error,
    );
  });

  function showErrors(error) {
    const messages = error?.fields ?? {};
    let shown = false;
    for (const [name, { input, error: slot }] of inputs) {
      const message = messages[name] ?? '';
      slot.textContent = message;
      input.setAttribute('aria-invalid', String(Boolean(message)));
      if (message && !shown) {
        input.focus();
        shown = true;
      }
    }
    formError.textContent = error && !shown ? error.message : '';
  }

  async function submit(event) {
    event.preventDefault();
    showErrors(null);
    button.disabled = true;
    try {
      const values = [...inputs].map(([name, { input }]) => [name, input.value]);
      await onSubmit(Object.fromEntries(values));
    } catch (error) {
      showErrors(error);
    } finally {
      button.disabled = false;
    }
  }

  return el('form', { onsubmit: submit }, ...rows, formError, button);
}

export const NEW_PASSWORD_FIELD = {
  type: 'password',
  autocomplete: 'new-password',
  minlength: '12',
  maxlength: '128',
  hint: 'At least 12 characters. A few unrelated words work well.',
};
