import { form, NEW_PASSWORD_FIELD } from '../js/components/form.js';
import { acceptInvitation, lookupInvitation } from '../js/services/people.service.js';
import { el } from '../js/utils/dom.js';

export async function renderInvitePage(container, { token, onDone }) {
  const { email, familyName } = await lookupInvitation(token);
  container.replaceChildren(
    el('h1', {}, `Join ${familyName}`),
    el('p', { class: 'lead' }, `Create your account for ${email}.`),
    form({
      submitLabel: 'Create account',
      fields: [
        { name: 'displayName', label: 'Your name', autocomplete: 'name', maxlength: '100' },
        { name: 'password', label: 'Password', ...NEW_PASSWORD_FIELD },
      ],
      onSubmit: async ({ displayName, password }) => {
        await acceptInvitation(token, displayName, password);
        onDone();
      },
    }),
  );
}
