import { el } from '../../utils/dom.js';

let nextId = 0;

/**
 * Shows a small window in front of the page and waits for an answer.
 * `actions`: [{ label, value, class }]. Escape and leaving the page answer nothing.
 * @returns {Promise<any>} the `value` of the chosen action, or undefined
 */
export function openModal({ title, content, actions }) {
  return new Promise((resolve) => {
    const id = `modal-${++nextId}`;
    const buttons = actions.map((action) =>
      el(
        'button',
        {
          type: 'button',
          class: action.class,
          onclick: () => {
            answer = action.value;
            dialog.close();
          },
        },
        action.label,
      ),
    );
    let answer;
    const dialog = el(
      'dialog',
      { class: 'modal', 'aria-labelledby': `${id}-title`, 'aria-describedby': `${id}-content` },
      el('h2', { id: `${id}-title` }, title),
      el('div', { id: `${id}-content` }, content),
      el('div', { class: 'modal-actions' }, ...buttons),
    );
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(answer);
    });
    // Inside the page content, so opening another page also removes it.
    document.getElementById('main').append(dialog);
    dialog.showModal();
  });
}

/**
 * Asks before something that is hard to undo. `label` names the action, such as "Delete".
 * The safe answer comes first and has the focus.
 */
export const confirmAction = async (question, label, title = 'Are you sure?') =>
  (await openModal({
    title,
    content: question,
    actions: [
      { label: 'Cancel', class: 'secondary' },
      { label, value: true, class: 'danger' },
    ],
  })) === true;
