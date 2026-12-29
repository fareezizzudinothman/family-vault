import { settings } from '../../core/settings.js';
import { listMedia, mediaUrl, uploadMedia } from '../../services/gallery.service.js';
import { el } from '../../utils/dom.js';
import { openDrawer } from '../drawer/drawer.js';
import { form } from '../form.js';
import { dropZone } from '../upload/upload.js';
import { toast } from '../toast/toast.js';

/**
 * Photos of the gallery that show something, such as an asset. They can be chosen from the
 * newest ones or added right here. `onSave(ids)` stores the choice. An empty list when this
 * person may not see photos.
 */
export function photoLinks({ user, photos, manage, onSave }) {
  const can = (permission) => user.permissions.includes(permission);
  if (!can('gallery.view') || !settings.modules.gallery) return [];

  async function choose() {
    const { media } = await listMedia({ kind: 'photo' });
    const ids = [...new Set([...photos, ...media.map(({ id }) => id)])];
    const boxes = ids.map((id, index) => {
      const box = el('input', { type: 'checkbox', value: id });
      box.checked = photos.includes(id);
      const image = el('img', {
        src: mediaUrl(id, 'thumbnail'),
        alt: `Photo ${index + 1}`,
        loading: 'lazy',
      });
      return { box, row: el('label', { class: 'photo-option' }, box, image) };
    });
    const editor = form({
      submitLabel: 'Save photos',
      fields: can('gallery.manage')
        ? [
            {
              name: 'files',
              label: 'Add new photos',
              type: 'file',
              multiple: '',
              accept: 'image/jpeg,image/png,image/webp',
              required: null,
              hint: 'They also appear under Photos, for the whole family.',
            },
          ]
        : [],
      onSubmit: async () => {
        const chosen = boxes.filter(({ box }) => box.checked).map(({ box }) => box.value);
        for (const file of editor.elements.files?.files ?? []) {
          chosen.push((await uploadMedia(file, { visibility: 'family' })).id);
        }
        await onSave([...new Set(chosen)]);
        close();
        toast('Saved.');
      },
    });
    if (editor.elements.files) dropZone(editor.elements.files);
    if (boxes.length) {
      editor
        .querySelector('.form-error')
        .before(
          el(
            'fieldset',
            { class: 'choices photo-choices' },
            el('legend', {}, 'Or choose from the newest'),
            ...boxes.map(({ row }) => row),
          ),
        );
    }
    const close = openDrawer({ title: 'Choose photos', content: editor });
  }

  if (!photos.length && !manage) return [];
  return [
    el(
      'section',
      { class: 'card' },
      el(
        'div',
        { class: 'card-head middle' },
        el('h2', {}, 'Photos'),
        ...(manage
          ? [
              el(
                'button',
                { type: 'button', class: 'secondary', onclick: choose },
                photos.length ? 'Change photos' : 'Add photos',
              ),
            ]
          : []),
      ),
      photos.length
        ? el(
            'div',
            { class: 'linked-photos' },
            ...photos.map((id, index) =>
              el(
                'a',
                { class: 'photo', href: `#/gallery/${id}`, 'aria-label': `Photo ${index + 1}` },
                el('img', { src: mediaUrl(id, 'thumbnail'), alt: '', loading: 'lazy' }),
              ),
            ),
          )
        : el('p', { class: 'muted' }, 'Nothing added yet.'),
    ),
  ];
}
