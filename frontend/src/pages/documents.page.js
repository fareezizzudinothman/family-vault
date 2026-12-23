import { filePreview } from '../js/components/file-preview.js';
import { form } from '../js/components/form.js';
import * as api from '../js/services/documents.service.js';
import { listMembers } from '../js/services/members.service.js';
import { el } from '../js/utils/dom.js';
import { formatDate, formatDateTime, formatSize } from '../js/utils/format.js';

const CATEGORIES = [
  ['identity', 'Identity'],
  ['personal', 'Personal'],
  ['family', 'Family'],
  ['education', 'Education'],
  ['medical', 'Medical'],
  ['financial', 'Financial'],
  ['legal', 'Legal'],
  ['property', 'Property'],
  ['insurance', 'Insurance'],
  ['vehicle', 'Vehicle'],
];
const VISIBILITY = [
  ['family', 'Family members with access to documents'],
  ['private', 'Only me'],
];
const SOON_DAYS = 90;

const nameOf = (options, value) => options.find(([key]) => key === value)?.[1];
const can = (user, permission) => user.permissions.includes(permission);
const section = (title, ...content) =>
  el('section', { class: 'card' }, el('h2', {}, title), ...content);
const secondary = (label, onclick) =>
  el('button', { type: 'button', class: 'secondary', onclick }, label);

/** "Expired" or "Expires" with the date, highlighted when it needs attention. */
function expiryLabel(expiresOn) {
  const today = new Date().toLocaleDateString('sv');
  const soon = new Date(Date.now() + SOON_DAYS * 86_400_000).toLocaleDateString('sv');
  const text = `${expiresOn < today ? 'Expired' : 'Expires'} ${formatDate(expiresOn)}`;
  return el('span', { class: expiresOn <= soon ? 'warn' : undefined }, text);
}

function documentRow(item) {
  const facts = [
    nameOf(CATEGORIES, item.category),
    ...item.members.map(({ name }) => name),
    ...item.tags.map((tag) => `#${tag}`),
    ...(item.visibility === 'private' ? ['Only me'] : []),
  ];
  return el(
    'li',
    { class: 'row' },
    el(
      'div',
      {},
      el('a', { href: `#/documents/${item.id}` }, item.title),
      el('div', { class: 'muted' }, facts.join(' · ')),
    ),
    ...(item.expiresOn ? [el('div', { class: 'muted' }, expiryLabel(item.expiresOn))] : []),
  );
}

export async function renderDocumentsPage(container, { user, trashed = false, member = '' }) {
  const [first, members] = await Promise.all([
    api.listDocuments({ trashed, member }),
    can(user, 'members.view') ? listMembers() : [],
  ]);
  const list = el('ul', { class: 'list' });
  const count = el('p', { class: 'muted', role: 'status' });
  const error = el('p', { class: 'form-error', role: 'alert' });
  const position = el('span', { class: 'muted' });
  const previous = secondary('Previous', () => load(page - 1));
  const next = secondary('Next', () => load(page + 1));
  let page = 1;
  let latest = 0;

  const filters = {};
  const field = (name, label, input) => {
    input.id = `documents-${name}`;
    filters[name] = input;
    return el('div', { class: 'field' }, el('label', { for: input.id }, label), input);
  };
  const select = (name, label, options) =>
    field(
      name,
      label,
      el(
        'select',
        { onchange: () => load(1) },
        ...options.map(([value, text]) => el('option', { value }, text)),
      ),
    );
  let typing;
  const search = el('input', {
    type: 'search',
    oninput: () => {
      clearTimeout(typing);
      typing = setTimeout(() => load(1), 250);
    },
  });
  const controls = el(
    'div',
    { class: 'filters' },
    field('search', 'Search', search),
    select('category', 'Category', [['', 'All'], ...CATEGORIES]),
    select('member', 'Person', [
      ['', 'Everyone'],
      ...members.map(({ id, fullName }) => [id, fullName]),
    ]),
    select('tag', 'Tag', [['', 'All'], ...first.tags.map((tag) => [tag, tag])]),
    select('expiring', 'Expiry', [
      ['', 'All'],
      ['0', 'Expired'],
      ['30', 'Within 30 days'],
      ['90', 'Within 90 days'],
      ['365', 'Within a year'],
    ]),
    select('sort', 'Sort by', [
      ['newest', 'Newest first'],
      ['title', 'Title'],
      ['expiry', 'Expiry date'],
    ]),
  );
  filters.member.value = member;

  function show(result) {
    list.replaceChildren(...result.documents.map(documentRow));
    if (result.documents.length === 0) {
      list.append(el('li', { class: 'muted' }, trashed ? 'Nothing here.' : 'No documents found.'));
    }
    count.textContent = `${result.total} ${result.total === 1 ? 'document' : 'documents'}`;
    position.textContent = `Page ${page} of ${result.pages}`;
    previous.disabled = page <= 1;
    next.disabled = page >= result.pages;
    pager.hidden = result.pages === 1;
  }

  async function load(wanted) {
    const request = ++latest;
    const values = Object.entries(filters).map(([name, input]) => [name, input.value]);
    try {
      const result = await api.listDocuments({
        ...Object.fromEntries(values),
        trashed,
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

  const pager = el('div', { class: 'row' }, previous, position, next);
  show(first);
  container.replaceChildren(
    el('h1', {}, trashed ? 'Trash' : 'Documents'),
    el(
      'p',
      { class: 'lead' },
      trashed
        ? 'Documents stay here until someone deletes them for good.'
        : `${user.familyName} · ${formatSize(first.usedBytes)} stored`,
    ),
    ...(can(user, 'documents.manage') && !trashed
      ? [el('p', {}, el('a', { class: 'button-link', href: '#/documents/new' }, 'Add documents'))]
      : []),
    controls,
    error,
    el('section', { class: 'card' }, count, list, pager),
    el(
      'p',
      { class: 'links' },
      trashed
        ? el('a', { href: '#/documents' }, 'Back to documents')
        : el('a', { href: '#/documents/trash' }, 'Trash'),
    ),
  );
}

export async function renderDocumentPage(container, { user, id }) {
  const item = await api.getDocument(id);
  const manage = can(user, 'documents.manage');
  const mayDelete =
    manage && (can(user, 'documents.delete') || (item.own && item.visibility === 'private'));
  const reload = () => renderDocumentPage(container, { user, id });
  const act = (work, after) => async () => {
    try {
      await work();
      await after();
    } catch (error) {
      window.alert(error.message);
    }
  };
  const toList = () => {
    location.hash = '#/documents';
  };

  const actions = [
    el(
      'a',
      { class: 'button-link', href: api.contentUrl(id, item.currentVersion, true), download: '' },
      'Download',
    ),
  ];
  if (manage && !item.trashed) {
    actions.push(
      el('a', { class: 'button-link', href: `#/documents/${id}/edit` }, 'Edit'),
      secondary(
        'Move to trash',
        act(() => api.trashDocument(id), toList),
      ),
    );
  }
  if (manage && item.trashed) {
    actions.push(
      secondary(
        'Restore',
        act(() => api.restoreDocument(id), reload),
      ),
    );
  }
  if (mayDelete && item.trashed) {
    const remove = act(() => api.deleteDocument(id), toList);
    actions.push(
      secondary('Delete for good', () => {
        const question = `Delete "${item.title}" and all its versions for good? This cannot be undone.`;
        if (window.confirm(question)) remove();
      }),
    );
  }

  const facts = [
    ['Category', nameOf(CATEGORIES, item.category)],
    ['People', item.members.map(({ name }) => name).join(', ')],
    ['Issued', item.issuedOn && formatDate(item.issuedOn)],
    ['Expiry', item.expiresOn && expiryLabel(item.expiresOn)],
    ['Tags', item.tags.join(', ')],
    ['Description', item.description],
    ['Visible to', nameOf(VISIBILITY, item.visibility)],
    ['File', `${item.originalName} (${formatSize(item.size)})`],
    ['Added', `${formatDateTime(item.createdAt)} by ${item.createdByName}`],
  ].filter(([, value]) => value);

  container.replaceChildren(
    el('p', {}, el('a', { href: '#/documents' }, 'All documents')),
    el('h1', {}, item.title),
    ...(item.trashed ? [el('p', { class: 'lead' }, 'This document is in the trash.')] : []),
    el('div', { class: 'actions preview' }, ...actions),
    filePreview({
      url: api.contentUrl(id, item.currentVersion),
      mimeType: item.mimeType,
      name: item.title,
    }),
    section(
      'Details',
      el(
        'dl',
        { class: 'facts' },
        ...facts.flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, value)]),
      ),
    ),
    versionsSection(item, manage && !item.trashed, reload),
  );
}

function versionsSection(item, manage, reload) {
  const rows = item.versions.map((version) =>
    el(
      'li',
      { class: 'row' },
      el(
        'div',
        {},
        `Version ${version.number}: ${version.originalName}`,
        el(
          'div',
          { class: 'muted' },
          `${formatDateTime(version.createdAt)} · ${version.uploadedByName} · ${formatSize(version.size)}`,
        ),
      ),
      el(
        'a',
        {
          href: api.contentUrl(item.id, version.number, true),
          download: '',
          'aria-label': `Download version ${version.number}`,
        },
        'Download',
      ),
    ),
  );
  const content = [el('ul', { class: 'list' }, ...rows)];
  if (manage) {
    const editor = form({
      submitLabel: 'Add version',
      fields: [{ name: 'file', label: 'Newer file', type: 'file' }],
      onSubmit: async () => {
        const [file] = editor.elements.file.files;
        const saved = await saveFile(file, (input) => api.addVersion(item.id, input));
        if (saved) await reload();
      },
    });
    content.push(editor);
  }
  return section('Versions', ...content);
}

/** Uploads a file and saves it, asking first if it is already stored. False if declined. */
async function saveFile(file, save) {
  const uploadId = await api.uploadFile(file);
  try {
    return { result: await save({ uploadId }) };
  } catch (error) {
    if (error.code !== 'DUPLICATE_FILE') throw error;
    if (!window.confirm(`${file.name}: ${error.message} Save it again anyway?`)) return false;
    return { result: await save({ uploadId, allowDuplicate: true }) };
  }
}

function detailFields(item) {
  const field = (name, label, attributes = {}) => ({
    name,
    label,
    value: item[name],
    required: null,
    autocomplete: 'off',
    ...attributes,
  });
  return [
    field('title', 'Title', { required: '', maxlength: '200' }),
    field('category', 'Category', { required: '', options: [['', 'Choose…'], ...CATEGORIES] }),
    field('visibility', 'Who can see it', {
      options: VISIBILITY,
      hint: 'Identity, medical, financial and legal documents also need a special permission.',
    }),
    field('issuedOn', 'Issue date', { type: 'date' }),
    field('expiresOn', 'Expiry date', { type: 'date' }),
    field('tags', 'Tags', { value: item.tags?.join(', '), hint: 'Separate tags with commas.' }),
    field('description', 'Description', { rows: '3', maxlength: '2000' }),
  ];
}

/** Adds check boxes for people to a form and returns a function that reads them. */
function addPeopleChoice(editor, members, chosen = []) {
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
          el('legend', {}, 'Who it is about'),
          ...boxes.map(({ row }) => row),
        ),
      );
  }
  return () => boxes.filter(({ box }) => box.checked).map(({ box }) => box.value);
}

const splitTags = (text) =>
  text
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
const withoutExtension = (name) => name.replace(/\.[^.]+$/, '').slice(0, 200) || name;

export async function renderDocumentAddPage(container, { user }) {
  const [{ limits }, members] = await Promise.all([
    api.listDocuments({}),
    can(user, 'members.view') ? listMembers() : [],
  ]);
  const progress = el('p', { class: 'success', role: 'status' });
  // Files saved before another one failed are not sent again.
  const saved = new Set();

  const editor = form({
    submitLabel: 'Save',
    fields: [
      {
        name: 'files',
        label: 'Files',
        type: 'file',
        multiple: '',
        accept: limits.extensions.map((extension) => `.${extension}`).join(','),
        hint: `Up to ${formatSize(limits.maxFileSize)} each. Choose several to add them together.`,
      },
      ...detailFields({ visibility: 'family' }).map((field) =>
        field.name === 'title'
          ? {
              ...field,
              required: null,
              hint: 'Leave empty to use the file name. Several files always use their names.',
            }
          : field,
      ),
    ],
    onSubmit: async ({ files: _path, title, tags, ...details }) => {
      const files = [...editor.elements.files.files];
      const memberIds = readPeople();
      const problems = [];
      let lastId;
      for (const [index, file] of files.entries()) {
        if (saved.has(file)) continue;
        progress.textContent = `Saving ${index + 1} of ${files.length}…`;
        try {
          if (file.size > limits.maxFileSize) {
            throw new Error(`Larger than ${formatSize(limits.maxFileSize)}.`);
          }
          const name = (files.length === 1 && title.trim()) || withoutExtension(file.name);
          const done = await saveFile(file, (input) =>
            api.createDocument({
              ...details,
              ...input,
              title: name,
              tags: splitTags(tags),
              memberIds,
            }),
          );
          if (done) lastId = done.result;
          saved.add(file);
        } catch (error) {
          // A wrong detail is the same for every file, so it is shown at its field.
          if (Object.keys(error.fields ?? {}).length) {
            progress.textContent = '';
            throw error;
          }
          problems.push(`${file.name}: ${error.message}`);
        }
      }
      progress.textContent = '';
      if (problems.length) throw new Error(problems.join(' '));
      if (files.length === 1 && lastId) location.hash = `#/documents/${lastId}`;
      else location.hash = '#/documents';
    },
  });
  const readPeople = addPeopleChoice(editor, members);

  container.replaceChildren(
    el('p', {}, el('a', { href: '#/documents' }, 'Cancel')),
    el('h1', {}, 'Add documents'),
    el('section', { class: 'card' }, editor, progress),
  );
}

export async function renderDocumentEditPage(container, { user, id }) {
  const [item, members] = await Promise.all([
    api.getDocument(id),
    can(user, 'members.view') ? listMembers() : [],
  ]);
  const editor = form({
    submitLabel: 'Save',
    fields: detailFields(item).filter(({ name }) => item.own || name !== 'visibility'),
    onSubmit: async ({ tags, ...details }) => {
      await api.updateDocument(id, {
        visibility: item.visibility,
        ...details,
        version: item.version,
        tags: splitTags(tags),
        memberIds: readPeople(),
      });
      location.hash = `#/documents/${id}`;
    },
  });
  const readPeople = addPeopleChoice(editor, members, item.members);
  container.replaceChildren(
    el('p', {}, el('a', { href: `#/documents/${id}` }, 'Cancel')),
    el('h1', {}, `Edit ${item.title}`),
    el('section', { class: 'card' }, editor),
  );
}
