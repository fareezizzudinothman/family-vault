import { pageHeader } from '../js/components/page-header/page-header.js';
import { avatar } from './members.page.js';
import { toast } from '../js/components/toast/toast.js';
import { card } from '../js/components/cards/cards.js';
import { form, newPasswordField, usernameField } from '../js/components/form.js';
import {
  changePassword,
  changeUsername,
  confirmMfaSetup,
  disableMfa,
  endSession,
  listSessions,
  startMfaSetup,
} from '../js/services/auth.service.js';
import { appVersion } from '../js/core/app-shell.js';
import { install, installState, onInstallChange } from '../js/core/install.js';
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
    pageHeader({
      title: 'My account',
      lead: `${user.displayName} · ${user.email}`,
      media: avatar({ id: user.id, fullName: user.displayName }, true),
    }),
    el(
      'div',
      { class: 'split' },
      el('div', {}, usernameSection(user, onUserChange), passwordSection(), devicesSection()),
      el('div', {}, mfaSection(user, onUserChange), appSection()),
    ),
  );
}

const INSTALL_TEXT = {
  installed: 'You are using the installed app.',
  ready: 'Get your own symbol on this device and open Family Vault like an app.',
  apple:
    'On an iPhone or iPad, open this page in Safari, tap the Share button and choose Add to Home Screen.',
  insecure: 'This address is not secure (HTTPS), so the app cannot be installed from here.',
  other:
    'To install it, look for Install or Add to Home screen in the menu of your browser. Chrome and Edge offer it.',
};

function appSection() {
  const text = el('p', {});
  const button = el('button', { type: 'button', onclick: install }, 'Install');
  const version = el('p', { class: 'muted' });
  const section = card('App on this device', text, button, version);
  const show = () => {
    const state = installState();
    text.textContent = INSTALL_TEXT[state];
    button.hidden = state !== 'ready';
  };
  show();
  onInstallChange(section, show);
  appVersion()
    .then((name) => (version.textContent = `Version ${name}`))
    .catch(() => {});
  return section;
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
  return card('Logged-in devices', message, list);
}

function usernameSection(user, onUserChange) {
  return card(
    'Username',
    el(
      'p',
      {},
      user.username
        ? 'Log in with this name or with your email address.'
        : 'You have none yet, so you log in with your email address. Choose one to log in faster.',
    ),
    form({
      submitLabel: 'Save username',
      fields: [{ ...usernameField, value: user.username }],
      onSubmit: async ({ username }) => {
        onUserChange({ ...user, username: await changeUsername(username) });
        toast('Username saved.');
      },
    }),
  );
}

function passwordSection() {
  const passwordForm = form({
    submitLabel: 'Change password',
    fields: [
      { ...PASSWORD_FIELD, name: 'currentPassword', label: 'Current password' },
      { name: 'newPassword', label: 'New password', ...newPasswordField() },
    ],
    onSubmit: async ({ currentPassword, newPassword }) => {
      await changePassword(currentPassword, newPassword);
      passwordForm.reset();
      toast('Password changed. Your other devices were logged out.');
    },
  });
  return card('Password', passwordForm);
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
