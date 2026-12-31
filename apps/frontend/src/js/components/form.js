import { settings } from '../core/settings.js';
import { el } from '../utils/dom.js';
import { makeSearchable } from './searchable-select/searchable-select.js';

let nextId = 0;
/** Longer lists are easier to search than to scroll. */
const SEARCH_FROM = 13;

/**
 * Builds a form with labels, error messages and a submit button.
 * `fields`: [{ name, label, hint, options, ...input attributes }]. `options` is a list of
 * [value, text] pairs and makes the field a select, with a search if it is long; `rows` makes it a text area; the type
 * `switch` turns something on or off and gives a boolean.
 * Fields are required unless `required: null` is given. `onSubmit(values)` may throw an
 * ApiError; its field messages appear under the inputs and others above the button.
 */
export function form({ fields, submitLabel, onSubmit }) {
  const inputs = new Map();
  const formError = el('p', { class: 'form-error', role: 'alert' });
  const button = el('button', { type: 'submit' }, submitLabel);

  const rows = fields.map(({ name, label, hint, options, value, ...attributes }) => {
    const id = `field-${++nextId}`;
    const input = el(
      options ? 'select' : attributes.rows ? 'textarea' : 'input',
      {
        id,
        name,
        required: '',
        'aria-describedby': `${id}-hint ${id}-error`,
        ...attributes,
        ...(attributes.type === 'switch' && { type: 'checkbox', role: 'switch', required: null }),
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
      for (const node of [input, input.searchField]) {
        node?.setAttribute('aria-invalid', String(Boolean(message)));
      }
      if (message && !shown) {
        input.dispatchEvent(new Event('field-error', { bubbles: true }));
        input.focus();
        shown = true;
      }
    }
    formError.textContent = error && !shown ? error.message : '';
  }

  const read = (input) => (input.getAttribute('role') === 'switch' ? input.checked : input.value);

  async function submit(event) {
    event.preventDefault();
    showErrors(null);
    button.disabled = true;
    try {
      const values = [...inputs].map(([name, { input }]) => [name, read(input)]);
      await onSubmit(Object.fromEntries(values));
    } catch (error) {
      showErrors(error);
    } finally {
      button.disabled = false;
    }
  }

  const element = el('form', { onsubmit: submit }, ...rows, formError, button);
  for (const { name, value } of fields) {
    const { input } = inputs.get(name);
    if (typeof value === 'boolean') input.checked = value;
    else if (value !== undefined && value !== null) input.value = value;
  }
  for (const { name, options } of fields) {
    if (options?.length >= SEARCH_FROM) makeSearchable(inputs.get(name).input);
  }
  return element;
}

/**
 * Edits a list of similar items, such as phone numbers, and saves it as a whole.
 * `onSave(items)` may throw an ApiError with field names like `items.0.number`.
 */
export function listEditor({ fields, items, itemName, onSave }) {
  const container = el('div');
  render(items);
  return container;

  function render(current) {
    const editor = form({
      submitLabel: 'Save',
      fields: current.flatMap((item, index) =>
        fields.map((field) => ({
          ...field,
          name: `items.${index}.${field.name}`,
          value: item[field.name] ?? field.value,
        })),
      ),
      onSubmit: () => onSave(read()),
    });
    const read = () =>
      current.map((_, index) =>
        Object.fromEntries(
          fields.map(({ name }) => [name, editor.elements[`items.${index}.${name}`].value]),
        ),
      );

    current.forEach((_, index) => {
      const remove = () => render(read().filter((_item, position) => position !== index));
      const last = editor.children[(index + 1) * fields.length - 1 + index];
      last.after(
        el(
          'p',
          { class: 'item-end' },
          el(
            'button',
            { type: 'button', class: 'secondary', onclick: remove },
            `Remove ${itemName} ${index + 1}`,
          ),
        ),
      );
    });
    const add = () => {
      render([...read(), {}]);
      container.querySelector(`[name="items.${current.length}.${fields[0].name}"]`).focus();
    };
    container.replaceChildren(
      editor,
      el(
        'p',
        {},
        el('button', { type: 'button', class: 'secondary', onclick: add }, `Add ${itemName}`),
      ),
    );
  }
}

/** For logging in: a username or an email address. */
export const loginField = {
  name: 'login',
  label: 'Username or email',
  autocomplete: 'username',
  autocapitalize: 'none',
  spellcheck: 'false',
  maxlength: '254',
};

/** For choosing a username. */
export const usernameField = {
  name: 'username',
  label: 'Username',
  hint: '3 to 30 letters, numbers, dots, - or _. You log in with it.',
  autocomplete: 'username',
  autocapitalize: 'none',
  spellcheck: 'false',
  minlength: '3',
  maxlength: '30',
};

export const newPasswordField = () => ({
  type: 'password',
  autocomplete: 'new-password',
  minlength: String(settings.passwordMin),
  maxlength: '128',
  hint: `At least ${settings.passwordMin} characters. A few unrelated words work well.`,
});
