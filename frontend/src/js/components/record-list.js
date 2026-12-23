import { mediaUrl } from '../services/gallery.service.js';
import { el } from '../utils/dom.js';
import { form } from './form.js';

const secondary = (label, onclick, description) =>
  el('button', { type: 'button', class: 'secondary', onclick, 'aria-label': description }, label);

/**
 * A card with similar records that can be added, changed and deleted in place.
 *
 * `kind`: { title, item, fields, lines, warn }. `fields` are those of `form`. `lines(record,
 * context)` gives the heading and the details below it, `warn(record)` a short warning.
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

  async function recordForm(record, close) {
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
        await reload();
      },
    });
    if (more) editor.querySelector('.form-error').before(more.element);
    return el('div', { class: 'record-form' }, editor, secondary('Cancel', close));
  }

  const adding = el('div');
  const add = secondary(`Add ${item}`, async () => {
    add.hidden = true;
    const close = () => {
      adding.replaceChildren();
      add.hidden = false;
    };
    adding.replaceChildren(await recordForm(null, close));
    adding.querySelector('input, select').focus();
  });

  const row = (record) => {
    const [heading, ...details] = lines(record, context);
    const warning = warn?.(record);
    const view = el('li', { class: 'row' });
    const edit = async () => {
      const close = () => view.replaceChildren(...content);
      view.replaceChildren(await recordForm(record, close));
    };
    const remove = async () => {
      if (!window.confirm(`Delete "${heading}"? This cannot be undone.`)) return;
      try {
        await onDelete(record);
      } catch (error) {
        window.alert(error.message);
      }
      await reload();
    };
    const content = [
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
          ...(warning ? [' ', el('span', { class: 'warn' }, warning)] : []),
          ...details.filter(Boolean).map((detail) => el('div', { class: 'muted' }, detail)),
          ...(record.note ? [el('div', { class: 'record-note' }, record.note)] : []),
        ),
      ),
      ...(manage
        ? [
            el(
              'div',
              { class: 'actions' },
              secondary('Edit', edit, `Edit ${heading}`),
              secondary('Delete', remove, `Delete ${heading}`),
            ),
          ]
        : []),
    ];
    view.append(...content);
    return view;
  };

  return el(
    'section',
    { class: 'card' },
    el('h2', {}, title),
    records.length
      ? el('ul', { class: 'list' }, ...records.map(row))
      : el('p', { class: 'muted' }, 'Nothing added yet.'),
    ...(manage ? [adding, add] : []),
  );
}
