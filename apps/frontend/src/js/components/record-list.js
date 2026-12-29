import { mediaUrl } from '../services/gallery.service.js';
import { el } from '../utils/dom.js';
import { openDrawer } from './drawer/drawer.js';
import { form } from './form.js';
import { icon } from './icons.js';
import { confirmAction } from './modal/modal.js';
import { toast, toastProblem } from './toast/toast.js';

const secondary = (label, onclick) =>
  el('button', { type: 'button', class: 'secondary', onclick }, label);

const small = (name, onclick, label) =>
  el('button', { type: 'button', class: 'plain', onclick, 'aria-label': label }, icon(name));

/**
 * A card with similar records that can be added, changed and deleted.
 *
 * `kind`: { title, item, fields, lines, warn }. `fields` are those of `form`. `lines(record,
 * context)` gives the heading and the details below it, `warn(record)` a short warning.
 * `journey` draws them as a timeline with photos.
 * `extra(record)` may add something to the form: { element, read() } with more values.
 * After each change `reload()` draws the page again.
 */
export function recordSection({
  kind,
  records,
  context,
  manage,
  reload,
  extra,
  onAdd,
  onSave,
  onDelete,
}) {
  const { title, item, lines, warn } = kind;

  async function openForm(record) {
    const more = await extra?.(record);
    const editor = form({
      submitLabel: record ? 'Save' : `Save ${item}`,
      fields: kind.fields.map((field) => ({
        ...field,
        value: record?.[field.name] ?? (record ? null : field.value),
      })),
      onSubmit: async (values) => {
        const input = { ...values, ...more?.read() };
        if (record) await onSave(record, { ...input, version: record.version });
        else await onAdd(input);
        close();
        toast('Saved.');
        await reload();
      },
    });
    if (more) editor.querySelector('.form-error').before(more.element);
    const close = openDrawer({ title: `${record ? 'Change' : 'Add'} ${item}`, content: editor });
  }

  const row = (record) => {
    const [heading, ...details] = lines(record, context);
    const warning = warn?.(record);
    const remove = async () => {
      if (!(await confirmAction(`Delete "${heading}"? This cannot be undone.`, 'Delete'))) return;
      try {
        await onDelete(record);
      } catch (error) {
        toastProblem(error);
      }
      await reload();
    };
    return el(
      'li',
      { class: 'row' },
      el(
        'div',
        { class: 'record' },
        ...(record.mediaId
          ? [
              el(
                'a',
                { href: `#/gallery/${record.mediaId}`, 'aria-label': `Photo: ${heading}` },
                el('img', {
                  class: 'record-photo',
                  src: mediaUrl(record.mediaId, 'thumbnail'),
                  alt: '',
                  loading: 'lazy',
                }),
              ),
            ]
          : []),
        el(
          'div',
          {},
          el('strong', {}, heading),
          ...(warning ? [' ', el('span', { class: 'chip urgent' }, warning)] : []),
          ...details.filter(Boolean).map((detail) => el('div', { class: 'muted' }, detail)),
          ...(record.note ? [el('div', { class: 'record-note' }, record.note)] : []),
        ),
      ),
      ...(manage
        ? [
            el(
              'div',
              { class: 'actions' },
              small('edit', () => openForm(record), `Edit ${heading}`),
              small('trash', remove, `Delete ${heading}`),
            ),
          ]
        : []),
    );
  };

  return el(
    'section',
    { class: 'card' },
    el(
      'div',
      { class: 'card-head middle' },
      el('h2', {}, title),
      ...(manage ? [secondary(`Add ${item}`, () => openForm(null))] : []),
    ),
    records.length
      ? el('ul', { class: kind.journey ? 'list journey' : 'list' }, ...records.map(row))
      : el('p', { class: 'muted' }, 'Nothing added yet.'),
  );
}
