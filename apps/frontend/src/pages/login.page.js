import { gate } from '../js/components/gate/gate.js';
import { form } from '../js/components/form.js';
import { login, loginWithCode } from '../js/services/auth.service.js';
import { el } from '../js/utils/dom.js';

export function renderLoginPage(container, { onLogin, notice }) {
  container.replaceChildren(
    gate(
      el('h1', {}, 'Log in'),
      el('p', { class: 'lead', role: 'status' }, notice ?? 'Welcome back.'),
      form({
        submitLabel: 'Log in',
        fields: [
          { name: 'email', label: 'Email', type: 'email', autocomplete: 'username' },
          {
            name: 'password',
            label: 'Password',
            type: 'password',
            autocomplete: 'current-password',
          },
        ],
        onSubmit: async ({ email, password }) => {
          const result = await login(email, password);
          if (result.mfaRequired) renderCodeStep(container, onLogin);
          else onLogin(result.user);
        },
      }),
      el(
        'p',
        { class: 'links' },
        el('a', { href: '#/forgot' }, 'Forgot your password?'),
        el('a', { href: '#/status' }, 'System status'),
      ),
    ),
  );
}

function renderCodeStep(container, onLogin) {
  container.replaceChildren(
    gate(
      el('h1', {}, 'Enter your code'),
      el('p', { class: 'lead' }, 'Open your authenticator app, or use one of your recovery codes.'),
      form({
        submitLabel: 'Continue',
        fields: [
          {
            name: 'code',
            label: 'Code',
            autocomplete: 'one-time-code',
            autocapitalize: 'characters',
          },
        ],
        onSubmit: async ({ code }) => onLogin((await loginWithCode(code)).user),
      }),
      // Reloading is the simplest way to drop the unfinished login.
      el('p', { class: 'links' }, el('a', { href: '/' }, 'Start again')),
    ),
  );
  container.querySelector('input').focus();
}
