import { gate } from '../js/components/gate/gate.js';
import { form, loginField, newPasswordField } from '../js/components/form.js';
import { requestReset, resetPassword } from '../js/services/auth.service.js';
import { el } from '../js/utils/dom.js';

const backToLogin = () =>
  el('p', { class: 'links' }, el('a', { href: '#/login' }, 'Back to log in'));

export function renderForgotPage(container) {
  container.replaceChildren(
    gate(
      el('h1', {}, 'Forgot your password?'),
      el('p', { class: 'lead' }, 'We will email you a link to choose a new one.'),
      form({
        submitLabel: 'Send link',
        fields: [loginField],
        onSubmit: async ({ login }) => {
          await requestReset(login);
          container.replaceChildren(
            gate(
              el('h1', {}, 'Check your email'),
              el(
                'p',
                { class: 'lead', role: 'status' },
                'If that account exists, a link is on its way. It works for 30 minutes.',
              ),
              backToLogin(),
            ),
          );
        },
      }),
      backToLogin(),
    ),
  );
}

export function renderResetPage(container, { token, onDone }) {
  container.replaceChildren(
    gate(
      el('h1', {}, 'Choose a new password'),
      el('p', { class: 'lead' }, 'You will be logged out on all your devices.'),
      form({
        submitLabel: 'Save password',
        fields: [{ name: 'password', label: 'New password', ...newPasswordField() }],
        onSubmit: async ({ password }) => {
          await resetPassword(token, password);
          onDone();
        },
      }),
      el('p', { class: 'links' }, el('a', { href: '#/forgot' }, 'Request a new link')),
    ),
  );
}
