import { form, newPasswordField } from '../js/components/form.js';
import {
  changePassword,
  confirmMfaSetup,
  disableMfa,
  endSession,
  listSessions,
  startMfaSetup,
} from '../js/services/auth.service.js';
import { formatDateTime, describeDevice } from '../js/utils/format.js';
import { el } from '../js/utils/dom.js';

const PASSWORD_FIELD = {
  name: 'password',
  label: 'Your password',
  type: 'password',
  autocomplete: 'current-password',
};

export function renderAccountPage(container, { user, onUserChange }) {
  container.replaceChildren(
    el('h1', {}, 'My account'),
    el('p', { class: 'lead' }, `${user.displayName} · ${user.email}`),
    passwordSection(),
    mfaSection(user, onUserChange),
    devicesSection(),
  );
}

function devicesSection() {
  const message = el('p', { class: 'form-error', role: 'alert' });
  const list = el('ul', { class: 'list' });

  async function refresh() {
    try {
      const sessions = await listSessions();
      list.replaceChildren(...sessions.map(deviceRow));
      message.textContent = '';
    } catch (error) {
      message.textContent = error.message;
    }
  }

  function deviceRow({ id, device, ip, lastSeenAt, current }) {
    const seen = current ? 'This device' : `Last used ${formatDateTime(lastSeenAt)}`;
    const logOut = async () => {
      // If it was already gone, refreshing shows that.
      await endSession(id).catch(() => {});
      await refresh();
    };
    return el(
      'li',
      { class: 'row' },
      el(
        'div',
        {},
        describeDevice(device),
        el('div', { class: 'muted' }, `${seen} · ${ip ?? 'unknown address'}`),
      ),
      ...(current
        ? []
        : [el('button', { type: 'button', class: 'secondary', onclick: logOut }, 'Log out')]),
    );
  }

  refresh();
  return el('section', { class: 'card' }, el('h2', {}, 'Logged-in devices'), message, list);
}

function passwordSection() {
  const done = el('p', { class: 'success', role: 'status' });
  const passwordForm = form({
    submitLabel: 'Change password',
    fields: [
      { ...PASSWORD_FIELD, name: 'currentPassword', label: 'Current password' },
      { name: 'newPassword', label: 'New password', ...newPasswordField() },
    ],
    onSubmit: async ({ currentPassword, newPassword }) => {
      done.textContent = '';
      await changePassword(currentPassword, newPassword);
      passwordForm.reset();
      done.textContent = 'Password changed. Your other devices were logged out.';
    },
  });
  return el('section', { class: 'card' }, el('h2', {}, 'Password'), passwordForm, done);
}

function mfaSection(user, onUserChange) {
  const section = el('section', { class: 'card' });
  const show = (...content) => section.replaceChildren(el('h2', {}, 'Two-step login'), ...content);

  function showOff() {
    show(
      el('p', {}, 'Off. Turn it on to ask for a code from your phone at each login.'),
      form({
        submitLabel: 'Turn on',
        fields: [PASSWORD_FIELD],
        onSubmit: async ({ password }) => showSetup(await startMfaSetup(password)),
      }),
    );
  }

  function showSetup({ secret, uri }) {
    show(
      el('p', {}, 'Add this key to an authenticator app, then enter the code the app shows.'),
      el('p', { class: 'code-block' }, secret.match(/.{4}/g).join(' ')),
      el('p', {}, el('a', { href: uri }, 'Open in an app on this device')),
      form({
        submitLabel: 'Confirm',
        fields: [
          { name: 'code', label: 'Code', inputmode: 'numeric', autocomplete: 'one-time-code' },
        ],
        onSubmit: async ({ code }) =>
          showRecoveryCodes((await confirmMfaSetup(code)).recoveryCodes),
      }),
    );
  }

  function showRecoveryCodes(codes) {
    show(
      el('p', { role: 'status' }, 'Two-step login is on. Save these recovery codes now.'),
      el('p', {}, 'Each one works once if you lose your phone. They are not shown again.'),
      el('ul', { class: 'code-block' }, ...codes.map((code) => el('li', {}, code))),
      el(
        'button',
        { type: 'button', onclick: () => onUserChange({ ...user, mfaEnabled: true }) },
        'I saved them',
      ),
    );
  }

  function showOn() {
    show(
      el('p', {}, 'On. You need a code from your phone at each login.'),
      form({
        submitLabel: 'Turn off',
        fields: [PASSWORD_FIELD],
        onSubmit: async ({ password }) => {
          await disableMfa(password);
          onUserChange({ ...user, mfaEnabled: false });
        },
      }),
    );
  }

  if (user.mfaEnabled) showOn();
  else showOff();
  return section;
}
