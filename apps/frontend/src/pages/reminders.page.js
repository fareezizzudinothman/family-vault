import { card } from '../js/components/cards/cards.js';
import { dueItem } from '../js/components/due-list/due-items.js';
import { dueGroups } from '../js/components/due-list/due-list.js';
import { emptyState } from '../js/components/empty-state/empty-state.js';
import { form } from '../js/components/form.js';
import { pageHeader } from '../js/components/page-header/page-header.js';
import { addPeopleChoice } from '../js/components/people-choice.js';
import { toast, toastProblem } from '../js/components/toast/toast.js';
import { settings } from '../js/core/settings.js';
import {
  getReminders,
  hideReminders,
  saveReminderSettings,
  showAllReminders,
} from '../js/services/reminders.service.js';
import { el } from '../js/utils/dom.js';

/** What can be turned off. Only for pages this person may open. */
const SECTIONS = [
  ['birthdays', 'Birthdays', 'members.view'],
  ['documents', 'Documents and IDs', 'documents.view'],
  ['children', 'Children', 'children.view', 'children'],
  ['insurance', 'Insurance', 'insurance.view', 'insurance'],
  ['vehicles', 'Vehicles', 'vehicles.view', 'vehicles'],
  ['property', 'Property', 'property.view', 'property'],
  ['inventory', 'Warranties', 'property.view', 'inventory'],
  ['subscriptions', 'Subscriptions', 'subscriptions.view', 'subscriptions'],
  ['finances', 'Finances', 'finances.view', 'finances'],
  ['emergency', 'Emergency information', 'emergency.view', 'emergency'],
];
const LEAD_DAYS = [
  ['7', '1 week before'],
  ['14', '2 weeks before'],
  ['30', '30 days before'],
  ['60', '60 days before'],
  ['90', '90 days before'],
];
const EMAILS = [
  ['off', 'No emails'],
  ['daily', 'Every day with something new'],
  ['weekly', 'Every Monday'],
];

export async function renderRemindersPage(container, { user }) {
  const { reminders, hidden, settings: chosen, emailAvailable } = await getReminders();
  const reload = () => renderRemindersPage(container, { user });
  const act = (work) => async () => {
    try {
      await work();
      await reload();
    } catch (error) {
      toastProblem(error);
    }
  };
  const button = (label, onclick, more) =>
    el('button', { type: 'button', class: 'secondary', onclick, ...more }, label);
  const items = reminders.map((reminder) => {
    const shown = dueItem(reminder);
    return {
      ...shown,
      action: button(
        'Hide',
        act(() => hideReminders([reminder.item])),
        { class: 'plain', 'aria-label': `Hide ${shown.title}` },
      ),
    };
  });

  container.replaceChildren(
    pageHeader({
      title: 'Reminders',
      lead: 'What to think of now. Only you see this list.',
      actions:
        items.length > 1
          ? [
              button(
                'Hide all',
                act(() => hideReminders(reminders.map(({ item }) => item))),
              ),
            ]
          : [],
    }),
    items.length
      ? card(null, ...dueGroups(items))
      : emptyState({
          icon: 'bell',
          title: 'Nothing to think of',
          text: 'Events, birthdays and dates from other pages appear here in time.',
        }),
    ...(hidden
      ? [
          el(
            'p',
            { class: 'row' },
            el('span', { class: 'muted' }, `${hidden} hidden`),
            button('Show hidden ones', act(showAllReminders)),
          ),
        ]
      : []),
    settingsCard(chosen, { user, emailAvailable, reload }),
  );
}

function settingsCard(chosen, { user, emailAvailable, reload }) {
  const sections = SECTIONS.filter(
    ([, , permission, module]) =>
      user.permissions.includes(permission) && (!module || settings.modules[module]),
  );
  const editor = form({
    submitLabel: 'Save',
    fields: [
      {
        name: 'leadDays',
        label: 'Renewals and payments',
        options: LEAD_DAYS,
        value: String(chosen.leadDays),
        hint: 'Events have their own time. Birthdays appear a week before.',
      },
      {
        name: 'email',
        label: 'Emails',
        options: EMAILS,
        value: chosen.email,
        hint: emailAvailable
          ? `To ${user.email}. They say only how many reminders there are, without names.`
          : 'Emails are not set up on this server.',
        disabled: emailAvailable ? null : '',
      },
    ],
    onSubmit: async (values) => {
      const wanted = read();
      const muted = sections.map(([id]) => id).filter((id) => !wanted.includes(id));
      await saveReminderSettings({ ...values, muted });
      await reload();
      toast('Saved.');
    },
  });
  const options = sections.map(([id, fullName]) => ({ id, fullName }));
  const wanted = sections
    .filter(([id]) => !chosen.muted.includes(id))
    .map(([id, name]) => ({ id, name }));
  const read = addPeopleChoice(editor, options, wanted, 'Remind me of');
  return card('Your settings', editor);
}
