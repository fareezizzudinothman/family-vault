import { avatar } from './members.page.js';
import { pageHeader } from '../js/components/page-header/page-header.js';
import { toast } from '../js/components/toast/toast.js';
import { confirmAction } from '../js/components/modal/modal.js';
import { card } from '../js/components/cards/cards.js';
import { form } from '../js/components/form.js';
import {
  getPerson,
  invite,
  listInvitations,
  listPeople,
  logOutPerson,
  renameFamily,
  revokeInvitation,
  sendPasswordReset,
  setPermission,
  updatePerson,
} from '../js/services/people.service.js';
import { el } from '../js/utils/dom.js';
import { formatDateTime, ROLE_NAMES } from '../js/utils/format.js';

const can = (user, permission) => user.permissions.includes(permission);

export async function renderPeoplePage(container, { user, onUserChange }) {
  const { users, assignableRoles } = await listPeople();
  const side = [
    ...(can(user, 'users.manage') ? [await invitationsSection(assignableRoles)] : []),
    ...(can(user, 'family.manage') ? [familySection(user, onUserChange)] : []),
  ];
  container.replaceChildren(
    pageHeader({
      title: 'Accounts',
      lead: `${user.familyName} · who can log in and what they see`,
    }),
    el(
      'div',
      { class: 'split' },
      card(
        'Who can log in',
        el('ul', { class: 'list' }, ...users.map((person) => personRow(person, user))),
      ),
      el('div', {}, ...side),
    ),
  );
}

function personRow(person, user) {
  const seen = person.lastSeenAt
    ? `Last seen ${formatDateTime(person.lastSeenAt)}`
    : 'Not logged in';
  const state = person.isActive ? seen : 'Deactivated';
  return el(
    'li',
    { class: 'row' },
    el(
      'div',
      { class: 'member' },
      avatar({ id: person.id, fullName: person.displayName }),
      el(
        'div',
        {},
        el('a', { href: `#/people/${person.id}` }, person.displayName),
        person.id === user.id ? ' (you)' : '',
        el(
          'div',
          { class: 'muted' },
          [person.username, person.email, state].filter(Boolean).join(' · '),
        ),
      ),
    ),
    el('span', { class: 'chip' }, ROLE_NAMES[person.role]),
  );
}

async function invitationsSection(roles) {
  const list = el('ul', { class: 'list' });
  const result = el('div', { role: 'status' });

  async function refresh() {
    const invitations = await listInvitations();
    list.replaceChildren(
      ...invitations.map(({ id, email, role, expiresAt, expired }) =>
        el(
          'li',
          { class: 'row' },
          el(
            'div',
            {},
            email,
            el(
              'div',
              { class: 'muted' },
              `${ROLE_NAMES[role]} · ${expired ? 'Expired' : `Valid until ${formatDateTime(expiresAt)}`}`,
            ),
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'secondary',
              onclick: async () => {
                await revokeInvitation(id).catch(() => {});
                await refresh();
              },
            },
            'Withdraw',
          ),
        ),
      ),
    );
  }

  const inviteForm = form({
    submitLabel: 'Invite',
    fields: [
      { name: 'email', label: 'Email', type: 'email', autocomplete: 'off' },
      { name: 'role', label: 'Role', options: roles.map((role) => [role, ROLE_NAMES[role]]) },
    ],
    onSubmit: async ({ email, role }) => {
      const { link, emailed } = await invite(email, role);
      result.replaceChildren(
        el(
          'p',
          {},
          emailed ? 'Invitation sent. You can also share this link:' : 'Share this link:',
        ),
        el('p', { class: 'code-block' }, link),
        el('p', { class: 'muted' }, 'It works once, for 7 days, and is not shown again.'),
      );
      inviteForm.reset();
      inviteForm.querySelector('select').value = defaultRole;
      await refresh();
    },
  });
  // Never preselect the most powerful role.
  const defaultRole = roles.includes('viewer') ? 'viewer' : roles.at(-1);
  inviteForm.querySelector('select').value = defaultRole;

  await refresh();
  return card('Invite someone', inviteForm, result, list);
}

function familySection(user, onUserChange) {
  return card(
    'Family name',
    form({
      submitLabel: 'Save name',
      fields: [{ name: 'name', label: 'Name', value: user.familyName, maxlength: '100' }],
      onSubmit: async ({ name }) => {
        await renameFamily(name);
        onUserChange({ ...user, familyName: name.trim() });
      },
    }),
  );
}

export async function renderPersonPage(container, { user, id }) {
  const [person, { assignableRoles, permissions }] = await Promise.all([
    getPerson(id),
    listPeople(),
  ]);
  show(person);

  function show(current, notice) {
    if (notice) toast(notice);
    const editable = current.canManage && can(user, 'users.manage');
    container.replaceChildren(
      pageHeader({
        back: ['#/people', 'All accounts'],
        title: current.displayName,
        lead: [current.username, current.email, ROLE_NAMES[current.role]]
          .filter(Boolean)
          .join(' · '),
        media: avatar({ id: current.id, fullName: current.displayName }, true),
      }),
      el(
        'div',
        { class: 'split' },
        permissionsSection(current),
        el('div', {}, ...(editable ? [detailsSection(current), accessSection(current)] : [])),
      ),
    );
  }

  function detailsSection(current) {
    const details = form({
      submitLabel: 'Save',
      fields: [
        { name: 'displayName', label: 'Name', value: current.displayName, maxlength: '100' },
        { name: 'role', label: 'Role', options: assignableRoles.map((r) => [r, ROLE_NAMES[r]]) },
      ],
      onSubmit: async (values) => show(await updatePerson(id, values), 'Saved.'),
    });
    details.querySelector('select').value = current.role;
    return card('Details', details);
  }

  function accessSection(current) {
    const error = el('p', { class: 'form-error', role: 'alert' });
    const action = (label, work) =>
      el(
        'button',
        {
          type: 'button',
          class: 'secondary',
          onclick: async () => {
            try {
              await work();
            } catch (problem) {
              error.textContent = problem.message;
            }
          },
        },
        label,
      );
    const toggle = async () => {
      const question = `Deactivate ${current.displayName}? They are logged out and cannot log in. Nothing is deleted.`;
      if (current.isActive && !(await confirmAction(question, 'Deactivate'))) return;
      const updated = await updatePerson(id, { isActive: !current.isActive });
      show(updated, updated.isActive ? 'Account activated.' : 'Account deactivated.');
    };
    return card(
      'Access',
      error,
      el(
        'div',
        { class: 'actions' },
        action('Send password reset', async () => {
          await sendPasswordReset(id);
          show(current, 'If email is set up, a reset link is on its way.');
        }),
        action('Log out everywhere', async () => {
          await logOutPerson(id);
          show(current, 'Logged out on every device.');
        }),
        action(current.isActive ? 'Deactivate account' : 'Activate account', toggle),
      ),
    );
  }

  function permissionsSection(current) {
    const editable =
      current.canManage && current.role !== 'super_admin' && can(user, 'users.permissions');
    const error = el('p', { class: 'form-error', role: 'alert' });
    const rows = Object.entries(permissions).map(([permission, label]) => {
      const allowed = current.permissions.includes(permission);
      if (!editable || !can(user, permission)) {
        return el('div', { class: 'check' }, label, el('strong', {}, allowed ? 'Yes' : 'No'));
      }
      const select = el(
        'select',
        {
          'aria-label': label,
          onchange: async () => {
            const value = { default: null, yes: true, no: false }[select.value];
            try {
              show(await setPermission(id, permission, value), 'Saved.');
            } catch (problem) {
              error.textContent = problem.message;
            }
          },
        },
        el('option', { value: 'default' }, 'As role'),
        el('option', { value: 'yes' }, 'Yes'),
        el('option', { value: 'no' }, 'No'),
      );
      const override = current.overrides[permission];
      select.value = override === undefined ? 'default' : override ? 'yes' : 'no';
      return el('div', { class: 'check' }, `${label} (now: ${allowed ? 'yes' : 'no'})`, select);
    });
    return card('Permissions', error, ...rows);
  }
}
