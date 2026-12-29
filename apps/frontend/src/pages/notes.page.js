import { card } from '../js/components/cards/cards.js';
import { emptyState } from '../js/components/empty-state/empty-state.js';
import { confirmAction } from '../js/components/modal/modal.js';
import { noteList } from '../js/components/note-card/note-card.js';
import {
  addDocumentChoice,
  buttonLink,
  editPage,
  itemParts,
  link,
  optionalField,
  seesDocuments,
} from '../js/components/owned-item/owned-item.js';
import { pageHeader } from '../js/components/page-header/page-header.js';
import { addPeopleChoice, splitTags } from '../js/components/people-choice.js';
import { plainText, setTask } from '../js/components/rich-text/parse.js';
import { richText, richTextField } from '../js/components/rich-text/rich-text.js';
import { toastProblem } from '../js/components/toast/toast.js';
import { listDocuments } from '../js/services/documents.service.js';
import { listMembers } from '../js/services/members.service.js';
import { deleteNote, notes, setFavourite, setPinned } from '../js/services/notes.service.js';
import { el } from '../js/utils/dom.js';
import { formatDay } from '../js/utils/format.js';

const KINDS = [
  ['general', 'General'],
  ['household', 'Household'],
  ['shopping', 'Shopping'],
  ['school', 'School'],
  ['travel', 'Travel'],
  ['recipe', 'Recipe'],
  ['idea', 'Idea'],
  ['other', 'Other'],
];
const SHOW = [
  ['', 'All notes'],
  ['favourite', 'My favourites'],
  ['private', 'Only mine'],
];
export const noteKind = (kind) => KINDS.find(([key]) => key === kind)?.[1];
const can = (user, permission) => user.permissions.includes(permission);
const changed = ({ updatedAt }) => formatDay(updatedAt);
const isPrivate = ({ visibility }) => visibility === 'private';

const asCard = (note) => ({
  href: `#/notes/${note.id}`,
  title: note.name,
  body: note.body,
  pinned: note.pinned,
  favourite: note.favourite,
  chips: [
    noteKind(note.category),
    ...(isPrivate(note) ? ['Only you see this'] : []),
    ...note.tags.map((tag) => `#${tag}`),
  ],
  foot: changed(note),
});

export async function renderNotesPage(container, { user, trashed = false }) {
  const all = await notes.list();
  const shown = all.filter(({ archived }) => archived === trashed);
  const inTrash = all.length - shown.length;
  if (trashed) {
    container.replaceChildren(
      pageHeader({
        back: ['#/notes', 'Notes'],
        title: 'Notes in the trash',
        lead: 'Open a note to restore it or to delete it for good.',
      }),
      shown.length
        ? noteList(shown.map(asCard))
        : emptyState({ icon: 'trash', title: 'The trash is empty' }),
    );
    return;
  }

  const select = (id, label, options) => {
    const input = el(
      'select',
      { id, onchange: () => show() },
      ...options.map(([value, text]) => el('option', { value }, text)),
    );
    return { input, field: el('div', { class: 'field' }, el('label', { for: id }, label), input) };
  };
  const search = el('input', { type: 'search', id: 'note-search', oninput: () => show() });
  const which = select('note-show', 'Show', SHOW);
  const kind = select('note-kind', 'Kind', [
    ['', 'All kinds'],
    ...KINDS.filter(([key]) => shown.some(({ category }) => category === key)),
  ]);
  const tags = [...new Set(shown.flatMap((note) => note.tags))].sort();
  const tag = select('note-tag', 'Tag', [['', 'All tags'], ...tags.map((name) => [name, name])]);
  const result = el('div');

  function show() {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const found = shown.filter((note) => {
      const people = note.people.map(({ name }) => name).join(' ');
      const text = `${note.name} ${plainText(note.body)} ${note.tags.join(' ')} ${people}`;
      return (
        words.every((word) => text.toLowerCase().includes(word)) &&
        (which.input.value !== 'favourite' || note.favourite) &&
        (which.input.value !== 'private' || isPrivate(note)) &&
        (!kind.input.value || note.category === kind.input.value) &&
        (!tag.input.value || note.tags.includes(tag.input.value))
      );
    });
    const pinned = found.filter((note) => note.pinned);
    const others = found.filter((note) => !note.pinned);
    result.replaceChildren(
      ...(pinned.length
        ? [el('h2', { class: 'notes-title' }, 'Pinned'), noteList(pinned.map(asCard))]
        : []),
      ...(pinned.length && others.length
        ? [el('h2', { class: 'notes-title' }, 'Other notes')]
        : []),
      ...(others.length ? [noteList(others.map(asCard))] : []),
      ...(found.length ? [] : [el('p', { class: 'muted' }, 'No note matches.')]),
    );
  }
  show();

  container.replaceChildren(
    pageHeader({
      title: 'Notes',
      lead: 'Lists, plans and things to remember, for the family or only for you.',
      actions: can(user, 'notes.manage') ? [buttonLink('#/notes/new', 'Add note')] : [],
    }),
    ...(shown.length
      ? [
          el(
            'div',
            { class: 'filters' },
            el(
              'div',
              { class: 'field' },
              el('label', { for: 'note-search' }, 'Search notes'),
              search,
            ),
            which.field,
            kind.field,
            ...(tags.length ? [tag.field] : []),
          ),
          result,
        ]
      : [
          emptyState({
            icon: 'notes',
            title: 'No notes yet',
            text: 'Write a shopping list, a recipe or a plan for a journey.',
          }),
        ]),
    ...(inTrash ? [el('p', { class: 'links' }, link('#/notes/trash', 'Trash'))] : []),
  );
}

/** Everything the server expects, to save one change. */
const inputOf = (note) => ({
  name: note.name,
  body: note.body,
  category: note.category,
  visibility: note.visibility,
  tags: note.tags,
  memberIds: note.people.map(({ id }) => id),
  documentIds: note.documents.map(({ id }) => id),
  version: note.version,
});

export async function renderNotePage(container, { user, id }) {
  const note = await notes.get(id);
  const reload = () => renderNotePage(container, { user, id });
  const manage = can(user, 'notes.manage');
  const mine = note.createdBy === user.id;
  const part = itemParts(notes, note, {
    user,
    permission: 'notes.manage',
    address: '#/notes',
    reload,
    labels: ['Move to trash', 'Restore'],
    confirm: [`Move "${note.name}" to the trash? You can restore it.`, 'Move to trash'],
  });
  const act = (work) => async () => {
    try {
      await work();
      await reload();
    } catch (error) {
      toastProblem(error);
    }
  };
  const button = (label, onclick, className = 'secondary') =>
    el('button', { type: 'button', class: className, onclick }, label);
  const remove = async () => {
    const question = `Delete "${note.name}" for good? This cannot be undone.`;
    if (!(await confirmAction(question, 'Delete for good'))) return;
    try {
      await deleteNote(id);
      location.hash = '#/notes/trash';
    } catch (error) {
      toastProblem(error);
    }
  };
  const actions = note.archived
    ? [
        ...part.actions.slice(1),
        ...(manage && (mine || can(user, 'notes.delete'))
          ? [button('Delete for good', remove, 'danger')]
          : []),
      ]
    : [
        ...part.actions.slice(0, 1),
        ...(manage
          ? [
              button(
                note.pinned ? 'Unpin' : 'Pin',
                act(() => setPinned(id, !note.pinned)),
              ),
            ]
          : []),
        button(
          note.favourite ? 'Remove from favourites' : 'Add to favourites',
          act(() => setFavourite(id, !note.favourite)),
        ),
        ...part.actions.slice(1),
      ];
  /** After a problem the page is drawn again, so a box never shows what was not saved. */
  const tick = async (line, done) => {
    const body = setTask(note.body, line, done);
    try {
      await notes.update(id, { ...inputOf(note), body });
      Object.assign(note, { body, version: note.version + 1 });
    } catch (error) {
      toastProblem(error);
      await reload().catch(() => {});
    }
  };
  /** One after the other: each change needs the version of the one before. */
  let saving = Promise.resolve();
  const onTask =
    manage && !note.archived
      ? (line, done) => (saving = saving.then(() => tick(line, done)))
      : undefined;

  const chip = (text) => el('span', { class: 'chip' }, text);
  const about = [
    ...(note.people.length
      ? [
          card(
            'Who it is about',
            el(
              'ul',
              { class: 'list' },
              ...note.people.map((person) =>
                el('li', {}, link(`#/members/${person.id}`, person.name)),
              ),
            ),
          ),
        ]
      : []),
    ...(note.documents.length ? part.documents : []),
  ];
  const text = card(
    null,
    note.body
      ? richText(note.body, { onTask })
      : el('p', { class: 'muted' }, 'This note has no text.'),
  );
  // Photos can be added by whoever may change the note; others only see them if there are any.
  const photos = manage || note.photos.length ? part.photos : [];
  container.replaceChildren(
    pageHeader({
      back: note.archived ? ['#/notes/trash', 'Notes in the trash'] : ['#/notes', 'Notes'],
      title: note.name,
      lead: `${mine || !note.author ? '' : `By ${note.author} · `}Changed ${changed(note)}`,
      chips: el(
        'p',
        { class: 'chips' },
        chip(noteKind(note.category)),
        ...(isPrivate(note) ? [chip('Only you see this')] : []),
        ...(note.pinned ? [chip('Pinned')] : []),
        ...(note.archived ? [chip('In the trash')] : []),
        ...note.tags.map((tag) => chip(`#${tag}`)),
      ),
      actions,
      primary: false,
    }),
    ...(about.length
      ? [el('div', { class: 'split' }, el('div', {}, text, ...photos), el('div', {}, ...about))]
      : [text, ...photos]),
  );
}

export async function renderNoteEditPage(container, { user, id }) {
  const [item, members, documents] = await Promise.all([
    id
      ? notes.get(id)
      : { category: 'general', visibility: 'family', tags: [], people: [], documents: [] },
    can(user, 'members.view') ? listMembers() : [],
    seesDocuments(user) ? listDocuments({}).then((found) => found.documents) : [],
  ]);
  const mine = !id || item.createdBy === user.id;
  const PEOPLE = 'Who it is about';
  const steps = [
    {
      title: 'Text',
      fields: [
        { name: 'name', label: 'Title', maxlength: '150', autocomplete: 'off' },
        optionalField('body', 'Text', {
          rows: '12',
          maxlength: '20000',
          hint: 'Never write passwords, PINs or card numbers here.',
        }),
      ],
    },
    {
      title: 'More',
      fields: [
        { name: 'category', label: 'Kind', options: KINDS },
        {
          name: 'visibility',
          label: 'Who sees it',
          options: [['family', 'The family'], ...(mine ? [['private', 'Only me']] : [])],
          hint: 'The family includes viewers and children with an account.',
        },
        optionalField('tags', 'Tags', {
          value: item.tags.join(', '),
          hint: 'Separate tags with commas.',
        }),
      ],
      choices: [PEOPLE, 'Documents'],
    },
  ];
  editPage(container, {
    item,
    steps,
    title: id ? 'Edit note' : 'Add note',
    back: id ? `#/notes/${id}` : '#/notes',
    addTo: (editor) => {
      richTextField(editor.elements.body);
      const about = addPeopleChoice(editor, members, item.people, PEOPLE);
      const papers = addDocumentChoice(editor, documents, item.documents);
      return () => ({ memberIds: about(), documentIds: papers() });
    },
    onSubmit: async ({ tags, ...input }) => {
      const values = { ...input, tags: splitTags(tags) };
      if (id) await notes.update(id, { ...values, version: item.version });
      location.hash = `#/notes/${id ?? (await notes.create(values))}`;
    },
  });
}
