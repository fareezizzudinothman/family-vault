import { settings } from '../../core/settings.js';
import { el } from '../../utils/dom.js';
import { card } from '../cards/cards.js';
import { form } from '../form.js';
import { confirmAction } from '../modal/modal.js';
import { pageHeader } from '../page-header/page-header.js';
import { addPeopleChoice } from '../people-choice.js';
import { photoLinks } from '../photo-links/photo-links.js';
import { recordSection } from '../record-list.js';
import { toastProblem } from '../toast/toast.js';
import { wizard } from '../wizard/wizard.js';

/** Parts of pages about things with records and documents: property, assets and finances. */

export const seesDocuments = (user) =>
  user.permissions.includes('documents.view') && settings.modules.documents;
export const link = (href, text) => el('a', { href }, text);
export const buttonLink = (href, text) => el('a', { class: 'button-link', href }, text);

/* Fields for `form()`. */
export const optionalField = (name, label, more = {}) => ({
  name,
  label,
  required: null,
  autocomplete: 'off',
  ...more,
});
export const amount = (name, label, more = {}) =>
  optionalField(name, label, {
    type: 'number',
    step: '0.01',
    min: '0',
    inputmode: 'decimal',
    ...more,
  });
export const day = (name, label, more = {}) =>
  optionalField(name, label, { type: 'date', ...more });
export const note = optionalField('note', 'Notes', { rows: '2', maxlength: '2000' });
/**
 * The buttons, record cards, photos and documents of a page about one thing. `service` comes
 * from `itemService()`, and `item` from its `get()`. `labels`: the buttons to move it to the
 * former ones and back. `confirm`: the question before moving it and the button to agree.
 */
export function itemParts(service, item, { user, permission, address, reload, labels, confirm }) {
  const manage = user.permissions.includes(permission);
  const [end, restore] = labels ?? ['No longer ours', 'We have it again'];
  const archive = async () => {
    const question = confirm ?? [
      `Move "${item.name}" to the former ones? Nothing is deleted.`,
      'Move',
    ];
    if (!item.archived && !(await confirmAction(...question))) return;
    try {
      await service.setArchived(item.id, !item.archived);
      await reload();
    } catch (error) {
      toastProblem(error);
    }
  };
  return {
    actions: manage
      ? [
          buttonLink(`${address}/${item.id}/edit`, 'Edit'),
          el(
            'button',
            { type: 'button', class: 'secondary', onclick: archive },
            item.archived ? restore : end,
          ),
        ]
      : [],
    records: (name, kind) =>
      recordSection({
        kind,
        records: item.records[name],
        manage,
        reload,
        onAdd: (values) => service.addRecord(item.id, name, values),
        onSave: (record, values) => service.updateRecord(item.id, name, record.id, values),
        onDelete: (record) => service.deleteRecord(item.id, name, record.id),
      }),
    photos: item.photos
      ? photoLinks({
          user,
          photos: item.photos,
          manage,
          onSave: async (ids) => {
            await service.setPhotos(item.id, ids);
            await reload();
          },
        })
      : [],
    documents: seesDocuments(user)
      ? [
          card(
            'Documents',
            item.documents.length
              ? el(
                  'ul',
                  { class: 'list' },
                  ...item.documents.map(({ id, title }) =>
                    el('li', {}, link(`#/documents/${id}`, title)),
                  ),
                )
              : el('p', { class: 'muted' }, 'None linked yet. Choose them under Edit.'),
          ),
        ]
      : [],
  };
}

const named = ({ id, title }) => ({ id, fullName: title, name: title });

/** Check boxes for the documents. Returns a function that reads them. */
export const addDocumentChoice = (editor, documents, chosen) =>
  addPeopleChoice(editor, documents.map(named), chosen.map(named), 'Documents');

/** Draws the form, in steps when something new is added. */
export function editPage(container, { item, steps, title, lead, back, addTo, onSubmit }) {
  const editor = form({
    submitLabel: item.id ? 'Save' : title,
    fields: steps
      .flatMap(({ fields }) => fields)
      .map((field) => ({ value: item[field.name], ...field })),
    onSubmit: (values) => onSubmit({ ...values, ...read() }),
  });
  const read = addTo(editor);
  if (!item.id) {
    wizard(
      editor,
      steps.map((step) => ({ ...step, fields: step.fields.map(({ name }) => name) })),
    );
  }
  container.replaceChildren(
    pageHeader({ back: [back, 'Cancel'], title, lead }),
    card(null, editor),
  );
}
