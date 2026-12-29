import { el } from '../utils/dom.js';

/** Adds check boxes for people to a form and returns a function that reads them. */
export function addPeopleChoice(editor, members, chosen = [], legend = 'Who it is about') {
  // People archived since then stay linked, although the list no longer offers them.
  const listed = new Set(members.map(({ id }) => id));
  const people = [
    ...members.map(({ id, fullName }) => ({ id, name: fullName })),
    ...chosen.filter(({ id }) => !listed.has(id)),
  ];
  const selected = new Set(chosen.map(({ id }) => id));
  const boxes = people.map(({ id, name }) => {
    const box = el('input', { type: 'checkbox', value: id });
    box.checked = selected.has(id);
    return { box, row: el('label', {}, box, name) };
  });
  if (boxes.length) {
    editor
      .querySelector('.form-error')
      .before(
        el(
          'fieldset',
          { class: 'choices' },
          el('legend', {}, legend),
          ...boxes.map(({ row }) => row),
        ),
      );
  }
  return () => boxes.filter(({ box }) => box.checked).map(({ box }) => box.value);
}

export const splitTags = (text) =>
  text
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
