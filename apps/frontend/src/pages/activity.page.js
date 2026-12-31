import { pageHeader } from '../js/components/page-header/page-header.js';
import { timeline } from '../js/components/timeline/timeline.js';
import { card } from '../js/components/cards/cards.js';
import { listActivity } from '../js/services/people.service.js';
import { el } from '../js/utils/dom.js';
import { formatDay, formatTime, ROLE_NAMES } from '../js/utils/format.js';

const ACTIONS = {
  'auth.login': 'Logged in',
  'auth.login_failed': 'Failed login',
  'auth.logout': 'Logged out',
  'auth.username_changed': 'Changed their username',
  'auth.password_changed': 'Changed their password',
  'auth.password_reset': 'Reset their password',
  'auth.two_step_on': 'Turned on two-step login',
  'auth.two_step_off': 'Turned off two-step login',
  'auth.recovered_on_server': 'Account recovered on the server',
  'family.created': 'Created the family',
  'family.renamed': 'Renamed the family',
  'invitations.created': 'Invited someone',
  'invitations.revoked': 'Withdrew an invitation',
  'invitations.accepted': 'Joined the family',
  'members.created': 'Added a family member',
  'members.updated': 'Changed a family member',
  'members.archived': 'Archived a family member',
  'members.restored': 'Restored a family member',
  'members.relationship_added': 'Added a relationship',
  'members.relationship_removed': 'Removed a relationship',
  'members.event_added': 'Added a timeline event',
  'members.event_removed': 'Removed a timeline event',
  'documents.created': 'Added a document',
  'documents.updated': 'Changed a document',
  'documents.version_added': 'Added a new version of a document',
  'documents.viewed': 'Opened a document',
  'documents.downloaded': 'Downloaded a document',
  'documents.trashed': 'Moved a document to the trash',
  'documents.restored': 'Restored a document',
  'documents.deleted': 'Deleted a document for good',
  'gallery.added': 'Added a photo or video',
  'gallery.updated': 'Changed a photo or video',
  'gallery.downloaded': 'Downloaded a photo or video',
  'gallery.trashed': 'Moved a photo or video to the trash',
  'gallery.restored': 'Restored a photo or video',
  'gallery.deleted': 'Deleted a photo or video for good',
  'gallery.album_created': 'Created an album',
  'gallery.album_updated': 'Changed an album',
  'gallery.album_deleted': 'Deleted an album',
  'children.added': 'Added a child',
  'children.updated': "Changed a child's birth details",
  'children.archived': "Archived a child's records",
  'children.restored': "Restored a child's records",
  'children.record_added': "Added to a child's records",
  'children.record_updated': "Changed a child's records",
  'children.record_deleted': "Deleted from a child's records",
  'contacts.created': 'Added a contact',
  'contacts.updated': 'Changed a contact',
  'contacts.archived': 'Moved a contact to the former ones',
  'contacts.restored': 'Took a contact back from the former ones',
  'calendar_events.created': 'Added an event',
  'calendar_events.updated': 'Changed an event',
  'calendar_events.archived': 'Cancelled an event',
  'calendar_events.restored': 'Took back the cancelling of an event',
  'emergency_profiles.created': 'Added emergency information',
  'emergency_profiles.updated': 'Changed emergency information',
  'emergency_profiles.viewed': 'Opened emergency information',
  'emergency_profiles.archived': 'Marked emergency information as no longer needed',
  'emergency_profiles.restored': 'Marked emergency information as needed again',
  'emergency_profiles.conditions_added': 'Added to emergency information',
  'emergency_profiles.conditions_updated': 'Changed emergency information',
  'emergency_profiles.conditions_deleted': 'Deleted from emergency information',
  'emergency_profiles.allergies_added': 'Added to emergency information',
  'emergency_profiles.allergies_updated': 'Changed emergency information',
  'emergency_profiles.allergies_deleted': 'Deleted from emergency information',
  'emergency_profiles.medications_added': 'Added to emergency information',
  'emergency_profiles.medications_updated': 'Changed emergency information',
  'emergency_profiles.medications_deleted': 'Deleted from emergency information',
  'savings.created': 'Added savings or an investment',
  'savings.updated': 'Changed savings or an investment',
  'savings.archived': 'Moved savings or an investment to the former ones',
  'savings.restored': 'Took savings or an investment back from the former ones',
  'savings.balances_added': 'Added a balance of savings',
  'savings.balances_updated': 'Changed a balance of savings',
  'savings.balances_deleted': 'Deleted a balance of savings',
  'loans.created': 'Added a loan',
  'loans.updated': 'Changed a loan',
  'loans.archived': 'Moved a loan to the former ones',
  'loans.restored': 'Took a loan back from the former ones',
  'loans.payments_added': 'Added a payment of a loan',
  'loans.payments_updated': 'Changed a payment of a loan',
  'loans.payments_deleted': 'Deleted a payment of a loan',
  'commitments.created': 'Added a commitment',
  'commitments.updated': 'Changed a commitment',
  'commitments.archived': 'Moved a commitment to the former ones',
  'commitments.restored': 'Took a commitment back from the former ones',
  'commitments.payments_added': 'Added a payment of a commitment',
  'commitments.payments_updated': 'Changed a payment of a commitment',
  'commitments.payments_deleted': 'Deleted a payment of a commitment',
  'notes.created': 'Added a note',
  'notes.updated': 'Changed a note',
  'notes.archived': 'Moved a note to the trash',
  'notes.restored': 'Took a note out of the trash',
  'notes.photos_changed': 'Changed the photos of a note',
  'notes.pinned': 'Pinned a note',
  'notes.unpinned': 'Unpinned a note',
  'notes.deleted': 'Deleted a note for good',
  'subscriptions.created': 'Added a subscription',
  'subscriptions.updated': 'Changed a subscription',
  'subscriptions.archived': 'Moved a subscription to the former ones',
  'subscriptions.restored': 'Took a subscription back from the former ones',
  'assets.maintenance_added': 'Added maintenance of a thing',
  'assets.maintenance_updated': 'Changed maintenance of a thing',
  'assets.maintenance_deleted': 'Deleted maintenance of a thing',
  'properties.created': 'Added a property',
  'properties.updated': 'Changed a property',
  'properties.archived': 'Moved a property to the former ones',
  'properties.restored': 'Took a property back from the former ones',
  'properties.photos_changed': 'Changed the photos of a property',
  'properties.valuations_added': 'Added a valuation of a property',
  'properties.valuations_updated': 'Changed a valuation of a property',
  'properties.valuations_deleted': 'Deleted a valuation of a property',
  'properties.maintenance_added': 'Added maintenance of a property',
  'properties.maintenance_updated': 'Changed maintenance of a property',
  'properties.maintenance_deleted': 'Deleted maintenance of a property',
  'properties.utilities_added': 'Added a bill of a property',
  'properties.utilities_updated': 'Changed a bill of a property',
  'properties.utilities_deleted': 'Deleted a bill of a property',
  'assets.created': 'Added a thing',
  'assets.updated': 'Changed a thing',
  'assets.archived': 'Moved a thing to the former ones',
  'assets.restored': 'Took a thing back from the former ones',
  'assets.photos_changed': 'Changed the photos of a thing',
  'assets.valuations_added': 'Added a valuation of a thing',
  'assets.valuations_updated': 'Changed a valuation of a thing',
  'assets.valuations_deleted': 'Deleted a valuation of a thing',
  'vehicles.created': 'Added a vehicle',
  'vehicles.updated': 'Changed a vehicle',
  'vehicles.sold': 'Marked a vehicle as sold',
  'vehicles.restored': 'Took a vehicle back from the sold ones',
  'vehicles.maintenance_added': 'Added work on a vehicle',
  'vehicles.maintenance_updated': 'Changed work on a vehicle',
  'vehicles.maintenance_deleted': 'Deleted work on a vehicle',
  'vehicles.tax_added': 'Added the road tax of a vehicle',
  'vehicles.tax_updated': 'Changed the road tax of a vehicle',
  'vehicles.tax_deleted': 'Deleted the road tax of a vehicle',
  'vehicles.workshops_added': 'Added the workshop of a vehicle',
  'vehicles.workshops_updated': 'Changed the workshop of a vehicle',
  'vehicles.workshops_deleted': 'Deleted the workshop of a vehicle',
  'insurance.created': 'Added an insurance policy',
  'insurance.updated': 'Changed an insurance policy',
  'insurance.ended': 'Marked an insurance policy as ended',
  'insurance.restored': 'Made an insurance policy active again',
  'insurance.claims_added': 'Added an insurance claim',
  'insurance.claims_updated': 'Changed an insurance claim',
  'insurance.claims_deleted': 'Deleted an insurance claim',
  'insurance.payments_added': 'Added an insurance payment',
  'insurance.payments_updated': 'Changed an insurance payment',
  'insurance.payments_deleted': 'Deleted an insurance payment',
  'settings.updated': 'Changed the settings',
  'settings.logo_changed': 'Changed the logo',
  'settings.storage_moved': 'Moved the file storage',
  'users.updated': 'Changed an account',
  'users.permissions_changed': 'Changed permissions',
  'users.logged_out': 'Logged someone out',
};

const show = (value) =>
  ROLE_NAMES[value] ?? { true: 'yes', false: 'no' }[String(value)] ?? String(value);

// Internal IDs mean nothing to readers.
function describeDetails({ relatedId, ...details }) {
  return Object.entries(details)
    .map(([key, value]) =>
      value && typeof value === 'object' && 'to' in value
        ? `${key}: ${show(value.from)} → ${show(value.to)}`
        : `${key}: ${show(value)}`,
    )
    .join(', ');
}

/** One line without the details, such as "Aminah: Logged in". */
export const describeAction = ({ action, actorName, targetName }) =>
  `${actorName ?? targetName ?? 'System'}: ${ACTIONS[action] ?? action}`;

function entryStop({ action, actorName, targetName, details, ip, createdAt }) {
  return {
    title: el(
      'span',
      {},
      el('strong', {}, actorName ?? targetName ?? 'System'),
      `: ${ACTIONS[action] ?? action}`,
      actorName && targetName ? ` (${targetName})` : '',
    ),
    when: [formatTime(createdAt), ip, describeDetails(details)].filter(Boolean).join(' · '),
  };
}

export async function renderActivityPage(container) {
  const list = el('div');
  const entries = [];
  const error = el('p', { class: 'form-error', role: 'alert' });
  const more = el('button', { type: 'button', class: 'secondary' }, 'Show older');
  let next = null;

  async function load() {
    more.disabled = true;
    try {
      const page = await listActivity(next);
      entries.push(...page.entries);
      const days = Map.groupBy(entries, ({ createdAt }) => formatDay(createdAt));
      list.replaceChildren(
        ...[...days].flatMap(([day, found]) => [
          el('h2', { class: 'day' }, day),
          timeline(found.map(entryStop)),
        ]),
      );
      next = page.next;
      more.hidden = !next;
      error.textContent = '';
    } catch (problem) {
      error.textContent = problem.message;
    }
    more.disabled = false;
  }

  more.addEventListener('click', load);
  container.replaceChildren(
    pageHeader({ title: 'Activity', lead: 'Logins and changes, newest first.' }),
    card(null, list, error, more),
  );
  await load();
}
