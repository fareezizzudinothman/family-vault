import { pageHeader } from '../js/components/page-header/page-header.js';
import { prefersStill } from '../js/components/animations/motion.js';
import { toast, toastProblem } from '../js/components/toast/toast.js';
import { dropZone, uploadProgress } from '../js/components/upload/upload.js';
import { confirmAction } from '../js/components/modal/modal.js';
import { card } from '../js/components/cards/cards.js';
import { emptyState } from '../js/components/empty-state/empty-state.js';
import { form } from '../js/components/form.js';
import { icon } from '../js/components/icons.js';
import { inlineEdit } from '../js/components/inline-edit/inline-edit.js';
import { addPeopleChoice, splitTags } from '../js/components/people-choice.js';
import { openSlideshow } from '../js/components/gallery/slideshow.js';
import * as api from '../js/services/gallery.service.js';
import { listMembers } from '../js/services/members.service.js';
import { el } from '../js/utils/dom.js';
import { formatClockTime, formatDateTime, formatMonth, formatSize } from '../js/utils/format.js';
import { createPoster } from '../js/utils/video-poster.js';

const CATEGORIES = [
  ['everyday', 'Everyday life'],
  ['celebration', 'Celebration'],
  ['holiday', 'Holiday'],
  ['school', 'School'],
  ['sports', 'Sports'],
  ['other', 'Other'],
];
const VISIBILITY = [
  ['family', 'Family members with access to photos'],
  ['private', 'Only me'],
];
const ACCEPT = 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,.m4v';

/** Months with fewer photos than this get a row that they fill together. */
const FEW = 5;

const nameOf = (options, value) => options.find(([key]) => key === value)?.[1];
const can = (user, permission) => user.permissions.includes(permission);
const secondary = (label, onclick) =>
  el('button', { type: 'button', class: 'secondary', onclick }, label);
const link = (href, label) => el('a', { class: 'button-link', href }, label);
const describe = ({ kind, caption, takenAt }) =>
  caption ?? `${kind === 'video' ? 'Video' : 'Photo'} from ${formatClockTime(takenAt)}`;

/** Runs `work` and shows a problem as a message. True if it succeeded. */
async function attempt(work) {
  try {
    await work();
    return true;
  } catch (error) {
    toastProblem(error);
    return false;
  }
}

/** The small square picture, or the large one for places where that would be blurred. */
export function thumbnail(item, large = false) {
  const size = large && item.kind === 'photo' ? 'preview' : 'thumbnail';
  return item.hasThumbnail
    ? el('img', { src: api.mediaUrl(item.id, size), alt: '', loading: 'lazy' })
    : el('span', { class: 'no-thumbnail' }, 'Video');
}

/** What the gallery showed last, to go to the next one from a single photo. */
let sequence = [];
/** The photo that was pressed and where it was, so it can grow from there. */
let opened = null;

function mediaTile(item, large) {
  const marks = [
    ...(item.kind === 'video' ? ['play'] : []),
    ...(item.favourite ? ['star'] : []),
    ...(item.visibility === 'private' ? ['lock'] : []),
  ];
  return el(
    'a',
    {
      class: 'photo',
      href: `#/gallery/${item.id}`,
      'aria-label': describe(item),
      onclick: ({ currentTarget }) => {
        opened = { id: item.id, from: currentTarget.getBoundingClientRect() };
      },
    },
    thumbnail(item, large),
    ...(item.caption
      ? [el('span', { class: 'photo-caption', 'aria-hidden': 'true' }, item.caption)]
      : []),
    ...(marks.length ? [el('span', { class: 'marks' }, ...marks.map((name) => icon(name)))] : []),
  );
}

export async function renderGalleryPage(container, options) {
  const { user, trashed = false, member = '', albumId } = options;
  const base = { trashed, album: albumId };
  const [album, first, members] = await Promise.all([
    albumId ? api.getAlbum(albumId) : null,
    api.listMedia({ ...base, member }),
    can(user, 'members.view') ? listMembers() : [],
  ]);
  const manage = can(user, 'gallery.manage');
  const reload = () => renderGalleryPage(container, options);

  const grid = el('div');
  const count = el('p', { class: 'muted count', role: 'status' });
  const error = el('p', { class: 'form-error', role: 'alert' });
  const more = secondary('Show more', () => load(page + 1));
  const selection = new Set();
  let selecting = false;
  let items = [];
  let page = 1;
  let latest = 0;

  const filters = {};
  const field = (name, label, input) => {
    input.id = `gallery-${name}`;
    filters[name] = input;
    return el('div', { class: 'field' }, el('label', { for: input.id }, label), input);
  };
  const select = (name, label, choices) =>
    field(
      name,
      label,
      el(
        'select',
        { onchange: () => load(1) },
        ...choices.map(([value, text]) => el('option', { value }, text)),
      ),
    );
  let typing;
  const controls = el(
    'div',
    { class: 'filters' },
    field(
      'search',
      'Search',
      el('input', {
        type: 'search',
        oninput: () => {
          clearTimeout(typing);
          typing = setTimeout(() => load(1), 250);
        },
      }),
    ),
    select('kind', 'Show', [
      ['', 'Everything'],
      ['photo', 'Photos'],
      ['video', 'Videos'],
    ]),
    select('favourite', 'Favourites', [
      ['', 'All'],
      ['true', 'Only favourites'],
    ]),
    select('member', 'Person', [
      ['', 'Everyone'],
      ...members.map(({ id, fullName }) => [id, fullName]),
    ]),
    select('category', 'Category', [['', 'All'], ...CATEGORIES]),
    select('tag', 'Tag', [['', 'All'], ...first.tags.map((tag) => [tag, tag])]),
  );
  filters.member.value = member;

  /** Newest first, with a heading for each month. */
  function drawGrid() {
    const months = Map.groupBy(items, ({ takenAt }) => takenAt.slice(0, 7));
    grid.replaceChildren(
      ...[...months].flatMap(([month, list]) => [
        el('h2', { class: 'month' }, formatMonth(month)),
        el(
          'div',
          { class: list.length < FEW ? `photos few few-${list.length}` : 'photos' },
          ...list.map((item, i) => drawTile(item, i, list.length)),
        ),
      ]),
    );
    if (items.length > 0) return;
    const searching = Object.values(filters).some(({ value }) => value);
    grid.append(
      emptyState({
        icon: 'photos',
        title: trashed ? 'The trash is empty' : 'No photos here',
        text: trashed
          ? null
          : searching
            ? 'Try other words or fewer filters.'
            : 'Photos and videos appear here by month.',
      }),
    );
  }
  function drawTile(item, position, inMonth) {
    const lead = position === 0 && (inMonth === 3 || inMonth >= FEW);
    const tile = mediaTile(item, lead || inMonth < FEW);
    // One large picture gives the month a face, if enough others stand around it.
    if (lead) tile.classList.add('lead-photo');
    if (!selecting) return tile;
    const mark = () => tile.setAttribute('aria-pressed', String(selection.has(item.id)));
    tile.setAttribute('role', 'button');
    tile.addEventListener('click', (event) => {
      event.preventDefault();
      if (!selection.delete(item.id)) selection.add(item.id);
      mark();
      updateBar();
    });
    mark();
    return tile;
  }

  function show(result) {
    items = page === 1 ? result.media : [...items, ...result.media];
    count.textContent = `${result.total} ${result.total === 1 ? 'item' : 'items'}`;
    more.hidden = page >= result.pages;
    sequence = items;
    slideshow.hidden = !items.some(({ kind }) => kind === 'photo');
    drawGrid();
  }
  async function load(wanted) {
    const request = ++latest;
    const values = Object.entries(filters).map(([name, input]) => [name, input.value]);
    try {
      const result = await api.listMedia({
        ...Object.fromEntries(values),
        ...base,
        page: wanted,
      });
      // A slow answer to an earlier search must not replace a newer one.
      if (request !== latest) return;
      page = wanted;
      error.textContent = '';
      show(result);
    } catch (problem) {
      if (request === latest) error.textContent = problem.message;
    }
  }

  const slideshow = secondary('Slideshow', () =>
    openSlideshow(items.filter(({ kind }) => kind === 'photo')),
  );

  // Selecting several at once.
  const bar = el('div', { class: 'card select-bar' });
  bar.hidden = true;
  const chosen = el('span', { role: 'status' });
  const barButtons = [];
  function updateBar() {
    chosen.textContent = `${selection.size} selected`;
    for (const button of barButtons) button.disabled = selection.size === 0;
  }
  const selectButton = secondary('Select', async () => {
    selecting = !selecting;
    selection.clear();
    selectButton.textContent = selecting ? 'Stop selecting' : 'Select';
    bar.hidden = !selecting;
    if (selecting && !bar.hasChildNodes()) await buildBar();
    updateBar();
    drawGrid();
  });
  async function buildBar() {
    const albums = (await api.listAlbums()).filter(({ id }) => id !== albumId);
    const target = el(
      'select',
      { 'aria-label': 'Album' },
      ...albums.map(({ id, title }) => el('option', { value: id }, title)),
    );
    const act = (label, work) => {
      const button = secondary(label, async () => {
        button.disabled = true;
        await attempt(() => work([...selection]));
        await reload();
      });
      barButtons.push(button);
      return button;
    };
    bar.append(
      chosen,
      ...(albums.length
        ? [target, act('Add to album', (ids) => api.addToAlbum(target.value, ids))]
        : []),
      ...(albumId
        ? [
            act('Take out of this album', async (ids) => {
              for (const id of ids) await api.removeFromAlbum(albumId, id);
            }),
          ]
        : []),
      act('Move to trash', async (ids) => {
        if (!(await confirmAction(`Move ${ids.length} to the trash?`, 'Move to trash'))) return;
        for (const id of ids) await api.trashMedia(id);
      }),
    );
  }

  const title = album?.title ?? (trashed ? 'Trash' : 'Photos and videos');
  const lead =
    album?.description ?? (trashed ? 'These stay here until someone deletes them for good.' : null);
  show(first);
  container.replaceChildren(
    pageHeader({
      back: album ? ['#/gallery/albums', 'All albums'] : null,
      title,
      lead: [lead, album?.visibility === 'private' && 'Only me'].filter(Boolean).join(' · '),
      actions: [
        ...(manage && !trashed
          ? [link(albumId ? `#/gallery/albums/${albumId}/add` : '#/gallery/new', 'Add photos')]
          : []),
        ...(albumId || trashed ? [] : [link('#/gallery/albums', 'Albums')]),
        ...(album && manage ? [link(`#/gallery/albums/${albumId}/edit`, 'Edit album')] : []),
        slideshow,
        ...(manage && !trashed ? [selectButton] : []),
      ],
    }),
    controls,
    error,
    bar,
    count,
    grid,
    el('p', {}, more),
    el(
      'p',
      { class: 'links' },
      trashed
        ? el('a', { href: '#/gallery' }, 'Back to photos and videos')
        : el('a', { href: '#/gallery/trash' }, 'Trash'),
    ),
  );
}

export async function renderMediaPage(container, { user, id }) {
  const item = await api.getMedia(id);
  const manage = can(user, 'gallery.manage');
  const mayDelete =
    manage && (can(user, 'gallery.delete') || (item.own && item.visibility === 'private'));
  const reload = () => renderMediaPage(container, { user, id });
  const act = (work, after) => async () => {
    if (await attempt(work)) await after();
  };
  const toGallery = () => {
    location.hash = '#/gallery';
  };

  const favourite = secondary(
    'Favourite',
    act(() => api.setFavourite(id, !item.favourite), reload),
  );
  favourite.setAttribute('aria-pressed', String(item.favourite));
  favourite.prepend(icon('star'));
  favourite.firstChild.classList.toggle('full', item.favourite);
  const actions = [
    ...(item.trashed ? [] : [favourite]),
    el(
      'a',
      {
        class: 'button-link',
        href: `${api.mediaUrl(id, 'original')}?download=true`,
        download: '',
      },
      'Download original',
    ),
  ];
  if (manage && !item.trashed) {
    actions.push(
      link(`#/gallery/${id}/edit`, 'Edit'),
      secondary(
        'Move to trash',
        act(() => api.trashMedia(id), toGallery),
      ),
    );
  }
  if (manage && item.trashed) {
    actions.push(
      secondary(
        'Restore',
        act(() => api.restoreMedia(id), reload),
      ),
    );
  }
  if (mayDelete && item.trashed) {
    const remove = act(() => api.deleteMedia(id), toGallery);
    actions.push(
      secondary('Delete for good', async () => {
        if (await confirmAction('This cannot be undone.', 'Delete', 'Delete this for good?'))
          remove();
      }),
    );
  }

  // Everything else stays as it is.
  const saveCaption = async (caption) => {
    await api.updateMedia(id, {
      caption,
      takenAt: item.takenAt,
      category: item.category,
      description: item.description,
      visibility: item.visibility,
      tags: item.tags,
      memberIds: item.members.map((member) => member.id),
      version: item.version,
    });
    toast('Saved.');
    await reload();
  };
  const facts = [
    [
      'Caption',
      manage && !item.trashed
        ? inlineEdit({
            label: 'Caption',
            value: item.caption,
            empty: 'None',
            maxlength: '200',
            onSave: saveCaption,
          })
        : item.caption,
    ],
    ['Taken', formatClockTime(item.takenAt)],
    ['People', item.members.map(({ name }) => name).join(', ')],
    ['Category', nameOf(CATEGORIES, item.category)],
    ['Tags', item.tags.join(', ')],
    ['Description', item.description],
    ['Visible to', nameOf(VISIBILITY, item.visibility)],
    [
      'Size',
      [item.width && `${item.width} × ${item.height}`, formatSize(item.size)]
        .filter(Boolean)
        .join(' · '),
    ],
    ['File', item.originalName],
    ['Added', `${formatDateTime(item.createdAt)} by ${item.createdByName}`],
  ].filter(([, value]) => value);

  container.replaceChildren(
    pageHeader({
      back: ['#/gallery', 'Photos and videos'],
      title: describe(item),
      lead: item.trashed ? 'This is in the trash.' : formatClockTime(item.takenAt),
      actions,
    }),
    el(
      'div',
      { class: 'viewer' },
      stage(item),
      card(
        'Details',
        el(
          'dl',
          { class: 'facts' },
          ...facts.flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, value)]),
          ...(item.albums.length
            ? [
                el('dt', {}, 'Albums'),
                el(
                  'dd',
                  { class: 'actions' },
                  ...item.albums.map((album) =>
                    el('a', { href: `#/gallery/albums/${album.id}` }, album.title),
                  ),
                ),
              ]
            : []),
        ),
      ),
    ),
  );
}

/** The photo in the dark, with the ones around it. Arrow keys go to the next one. */
function stage(item) {
  const view = viewer(item);
  const index = sequence.findIndex(({ id }) => id === item.id);
  const address = (other) => `#/gallery/${other.id}`;
  const turn = (other, className, label) =>
    other
      ? [
          el(
            'a',
            { class: `stage-turn ${className}`, href: address(other), 'aria-label': label },
            icon('back'),
          ),
        ]
      : [];
  const [before, after] = index < 0 ? [] : [sequence[index - 1], sequence[index + 1]];
  const nearby = index < 0 ? [] : sequence.slice(Math.max(0, index - 4), index + 5);
  if (view.matches('img')) growFrom(item.id, view);

  const onKey = (event) => {
    if (!view.isConnected) return document.removeEventListener('keydown', onKey);
    if (event.target.closest?.('input, select, textarea, video, dialog')) return;
    const other = { ArrowLeft: before, ArrowRight: after }[event.key];
    if (other) location.hash = address(other);
  };
  document.addEventListener('keydown', onKey);
  return el(
    'div',
    { class: 'stage' },
    el('div', { class: 'stage-view' }, view),
    ...turn(before, 'previous', 'Previous'),
    ...turn(after, 'next', 'Next'),
    ...(nearby.length > 1
      ? [
          el(
            'nav',
            { class: 'film', 'aria-label': 'Nearby' },
            ...nearby.map((other) =>
              el(
                'a',
                {
                  href: address(other),
                  'aria-label': describe(other),
                  'aria-current': other.id === item.id ? 'true' : null,
                },
                thumbnail(other),
              ),
            ),
          ),
        ]
      : []),
  );
}

/** Lets the photo grow out of the small one that was pressed in the gallery. */
async function growFrom(id, image) {
  const from = opened?.id === id ? opened.from : null;
  opened = null;
  if (!from || prefersStill()) return;
  await image.decode().catch(() => {});
  const to = image.getBoundingClientRect();
  if (!to.width) return;
  const [x, y] = [from.left - to.left, from.top - to.top];
  const scale = Math.max(from.width / to.width, from.height / to.height);
  image.animate(
    [
      { transformOrigin: '0 0', transform: `translate(${x}px, ${y}px) scale(${scale})` },
      { transformOrigin: '0 0' },
    ],
    { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
  );
}

function viewer(item) {
  if (item.kind === 'photo') {
    return el('img', { src: api.mediaUrl(item.id, 'preview'), alt: describe(item) });
  }
  const message = el('p', { class: 'muted', role: 'alert' });
  const video = el('video', {
    controls: '',
    playsinline: '',
    preload: 'metadata',
    src: api.mediaUrl(item.id, 'original'),
    ...(item.hasThumbnail && { poster: api.mediaUrl(item.id, 'thumbnail') }),
    onerror: () => {
      message.textContent = 'This browser cannot play the video. Download it to watch it.';
    },
  });
  return el('div', {}, video, message);
}

export async function renderMediaEditPage(container, { user, id }) {
  const [item, members] = await Promise.all([
    api.getMedia(id),
    can(user, 'members.view') ? listMembers() : [],
  ]);
  const field = (name, label, attributes = {}) => ({
    name,
    label,
    value: item[name],
    required: null,
    autocomplete: 'off',
    ...attributes,
  });
  const editor = form({
    submitLabel: 'Save',
    fields: [
      field('caption', 'Caption', { maxlength: '200' }),
      field('takenAt', 'Taken on', { type: 'datetime-local', step: '1', required: '' }),
      field('category', 'Category', { options: [['', 'None'], ...CATEGORIES] }),
      field('tags', 'Tags', { value: item.tags.join(', '), hint: 'Separate tags with commas.' }),
      field('description', 'Description', { rows: '3', maxlength: '2000' }),
      ...(item.own ? [field('visibility', 'Who can see it', { options: VISIBILITY })] : []),
    ],
    onSubmit: async ({ tags, ...values }) => {
      await api.updateMedia(id, {
        visibility: item.visibility,
        ...values,
        version: item.version,
        tags: splitTags(tags),
        memberIds: readPeople(),
      });
      location.hash = `#/gallery/${id}`;
    },
  });
  const readPeople = addPeopleChoice(editor, members, item.members, 'Who is in it');
  container.replaceChildren(
    pageHeader({ back: [`#/gallery/${id}`, 'Cancel'], title: 'Edit details' }),
    el('div', { class: 'edit-thumbnail' }, thumbnail(item)),
    card(null, editor),
  );
}

/** The clock time of a moment on this device, `YYYY-MM-DDTHH:MM:SS`. */
const clockTime = (milliseconds) =>
  new Date(milliseconds).toLocaleString('sv').replace(' ', 'T').slice(0, 19);

export async function renderMediaAddPage(container, { albumId }) {
  const [{ limits }, albums] = await Promise.all([api.listMedia({}), api.listAlbums()]);
  const back = albumId ? `#/gallery/albums/${albumId}` : '#/gallery';
  const progress = uploadProgress();
  const problems = el('ul', { class: 'list form-error' });

  const editor = form({
    submitLabel: 'Add',
    fields: [
      {
        name: 'files',
        label: 'Photos and videos',
        type: 'file',
        multiple: '',
        accept: ACCEPT,
        hint: `Photos up to ${formatSize(limits.photo)}, videos up to ${formatSize(limits.video)}.`,
      },
      {
        name: 'album',
        label: 'Album',
        required: null,
        value: albumId,
        options: [['', 'None'], ...albums.map(({ id, title }) => [id, title])],
      },
      { name: 'visibility', label: 'Who can see them', options: VISIBILITY },
    ],
    onSubmit: async ({ album, visibility }) => {
      const files = [...editor.elements.files.files];
      problems.replaceChildren();
      let known = 0;
      let failed = 0;
      for (const [index, file] of files.entries()) {
        progress.step(index, files.length, `Adding ${index + 1} of ${files.length}…`);
        try {
          const { id, duplicate } = await api.uploadMedia(file, {
            album,
            visibility,
            date: clockTime(file.lastModified),
          });
          if (duplicate) known++;
          else if (!file.type.startsWith('image/')) await addPoster(id, file);
        } catch (error) {
          failed++;
          problems.append(el('li', {}, `${file.name}: ${error.message}`));
          if (error.code === 'NOT_LOGGED_IN') return;
        }
      }
      const added = files.length - known - failed;
      const result =
        `${added} added.` + (known ? ` ${known} were already here and not stored again.` : '');
      progress.end(result);
      if (failed === 0 && known === 0) {
        toast(result);
        location.hash = back;
      }
      // Choosing the same files again then only sends what is missing.
      else chosenFiles.clear();
    },
  });
  const chosenFiles = dropZone(editor.elements.files);
  const albumField = editor.elements.album;
  albumField.addEventListener('change', followAlbum);
  function followAlbum() {
    const album = albums.find(({ id }) => id === albumField.value);
    // What goes into a private album should not appear to others by accident.
    if (album?.visibility === 'private') editor.elements.visibility.value = 'private';
  }
  followAlbum();

  container.replaceChildren(
    pageHeader({ back: [back, 'Back'], title: 'Add photos and videos' }),
    card(null, editor, progress.element, problems),
  );
}

/** Only a nicety, so a failure is not reported. */
async function addPoster(id, file) {
  const poster = await createPoster(file);
  if (poster) await api.setPoster(id, poster).catch(() => {});
}

export async function renderAlbumsPage(container, { user }) {
  const albums = await api.listAlbums();
  container.replaceChildren(
    pageHeader({
      back: ['#/gallery', 'Photos and videos'],
      title: 'Albums',
      actions: can(user, 'gallery.manage') ? [link('#/gallery/albums/new', 'New album')] : [],
    }),
    albums.length
      ? el(
          'div',
          { class: 'albums' },
          ...albums.map(({ id, title, count, coverId, visibility }) =>
            el(
              'a',
              { class: 'album', href: `#/gallery/albums/${id}` },
              el(
                'span',
                { class: 'album-cover' },
                coverId
                  ? el('img', { src: api.mediaUrl(coverId, 'preview'), alt: '', loading: 'lazy' })
                  : el('span', { class: 'no-thumbnail' }, 'Empty'),
              ),
              el('strong', {}, title),
              el(
                'span',
                { class: 'muted' },
                `${count} ${count === 1 ? 'item' : 'items'}${visibility === 'private' ? ' · Only me' : ''}`,
              ),
            ),
          ),
        )
      : emptyState({
          icon: 'photos',
          title: 'No albums yet',
          text: 'An album collects photos of one occasion.',
        }),
  );
}

export async function renderAlbumEditPage(container, { id }) {
  const album = id ? await api.getAlbum(id) : { own: true, visibility: 'family' };
  const editor = form({
    submitLabel: id ? 'Save' : 'Create album',
    fields: [
      { name: 'title', label: 'Title', value: album.title, maxlength: '100' },
      {
        name: 'description',
        label: 'Description',
        value: album.description,
        rows: '3',
        maxlength: '2000',
        required: null,
      },
      ...(album.own
        ? [
            {
              name: 'visibility',
              label: 'Who can see this album',
              value: album.visibility,
              options: VISIBILITY,
              hint: 'Photos keep their own setting. Changing the album does not change them.',
            },
          ]
        : []),
    ],
    onSubmit: async (values) => {
      const input = { visibility: album.visibility, ...values };
      const target = id ?? (await api.createAlbum(input));
      if (id) await api.updateAlbum(id, { ...input, version: album.version });
      location.hash = `#/gallery/albums/${target}`;
    },
  });
  const remove = secondary('Delete album', async () => {
    const question = `Delete the album "${album.title}"? Its photos and videos stay.`;
    if (!(await confirmAction(question, 'Delete'))) return;
    if (await attempt(() => api.deleteAlbum(id))) location.hash = '#/gallery/albums';
  });
  container.replaceChildren(
    pageHeader({
      back: [`#/gallery/albums${id ? `/${id}` : ''}`, 'Cancel'],
      title: id ? 'Edit album' : 'New album',
    }),
    card(null, editor),
    ...(id ? [remove] : []),
  );
}
