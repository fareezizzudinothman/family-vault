import { renderAccountPage } from '../pages/account.page.js';
import { renderActivityPage } from '../pages/activity.page.js';
import {
  renderDocumentAddPage,
  renderDocumentEditPage,
  renderDocumentPage,
  renderDocumentsPage,
} from '../pages/documents.page.js';
import {
  renderAlbumEditPage,
  renderAlbumsPage,
  renderGalleryPage,
  renderMediaAddPage,
  renderMediaEditPage,
  renderMediaPage,
} from '../pages/gallery.page.js';
import {
  renderChildEditPage,
  renderChildPage,
  renderChildrenPage,
} from '../pages/children.page.js';
import {
  renderInsurancePage,
  renderPolicyEditPage,
  renderPolicyPage,
} from '../pages/insurance.page.js';
import {
  renderVehicleEditPage,
  renderVehiclePage,
  renderVehiclesPage,
} from '../pages/vehicles.page.js';
import {
  renderAssetEditPage,
  renderAssetPage,
  renderFormerThingsPage,
  renderInventoryPage,
  renderWarrantiesPage,
} from '../pages/inventory.page.js';
import { renderNoteEditPage, renderNotePage, renderNotesPage } from '../pages/notes.page.js';
import {
  renderFormerSubscriptionsPage,
  renderSubscriptionEditPage,
  renderSubscriptionPage,
  renderSubscriptionsPage,
} from '../pages/subscriptions.page.js';
import {
  renderPropertyDetailPage,
  renderPropertyEditPage,
  renderPropertyPage,
} from '../pages/property.page.js';
import {
  renderFinanceEditPage,
  renderFinanceItemPage,
  renderFinancesPage,
  renderFormerFinancesPage,
} from '../pages/finances.page.js';
import {
  renderContactEditPage,
  renderContactPage,
  renderContactsPage,
  renderFormerContactsPage,
} from '../pages/contacts.page.js';
import {
  renderEmergencyEditPage,
  renderEmergencyPage,
  renderEmergencyProfilePage,
} from '../pages/emergency.page.js';
import {
  renderCalendarPage,
  renderCancelledPage,
  renderEventEditPage,
  renderEventPage,
  renderYearPage,
} from '../pages/calendar.page.js';
import { renderRemindersPage } from '../pages/reminders.page.js';
import { renderInvitePage } from '../pages/invite.page.js';
import { renderLoginPage } from '../pages/login.page.js';
import { renderForgotPage, renderResetPage } from '../pages/password.page.js';
import {
  avatar,
  renderMemberEditPage,
  renderMembersPage,
  renderMemberPage,
} from '../pages/members.page.js';
import { renderPeoplePage, renderPersonPage } from '../pages/people.page.js';
import { renderStatusPage } from '../pages/status.page.js';
import { renderTreePage } from '../pages/tree.page.js';
import { renderDashboardPage } from '../pages/dashboard.page.js';
import { renderSettingsPage } from '../pages/settings.page.js';
import { closeNotice } from './components/toast/toast.js';
import { reminderBell } from './components/reminder-bell/reminder-bell.js';
import { themePicker } from './components/theme-picker/theme-picker.js';
import { drawNavigation } from './components/navigation/navigation.js';
import { guideButton } from './components/guide/guide.js';
import { gate } from './components/gate/gate.js';
import { pageHeader } from './components/page-header/page-header.js';
import { startNewestVersion, watchVersions } from './core/app-shell.js';
import { suggestInstall } from './core/install.js';
import { watchNetwork } from './core/network.js';
import { applyTheme } from './core/theme.js';
import { loadSettings, settings } from './core/settings.js';
import { getSessionUser, logout } from './services/auth.service.js';
import { el } from './utils/dom.js';
import { ROLE_NAMES } from './utils/format.js';

const main = document.getElementById('main');
const nav = document.getElementById('nav');
const userBox = document.getElementById('user');
const logoutButton = document.getElementById('logout');
const bell = reminderBell();
let user = null;
/** False while the server could not say who is logged in. */
let started = false;
/** At least as long as the slowest entrance in animations.css. */
const ENTER_MS = 900;

/** Hiding links is only convenience. The server checks every request itself. */
const NAV = [
  { path: '/', label: 'Home', icon: 'home', tone: 'home', bar: true },
  {
    path: '/calendar',
    label: 'Calendar',
    permission: 'calendar.view',
    module: 'calendar',
    icon: 'calendar',
    tone: 'calendar',
  },
  {
    path: '/notes',
    label: 'Notes',
    permission: 'notes.view',
    module: 'notes',
    icon: 'notes',
    tone: 'notes',
  },
  {
    path: '/members',
    label: 'Family',
    group: 'People',
    permission: 'members.view',
    icon: 'family',
    tone: 'family',
    bar: true,
  },
  {
    path: '/tree',
    label: 'Family tree',
    group: 'People',
    permission: 'members.view',
    module: 'familyTree',
    icon: 'tree',
    tone: 'tree',
  },
  {
    path: '/children',
    label: 'Children',
    group: 'People',
    permission: 'children.view',
    module: 'children',
    icon: 'children',
    tone: 'children',
  },
  {
    path: '/contacts',
    label: 'Contacts',
    group: 'People',
    permission: 'contacts.view',
    module: 'contacts',
    icon: 'contacts',
    tone: 'contacts',
  },
  {
    path: '/emergency',
    label: 'Emergency',
    group: 'People',
    permission: 'emergency.view',
    module: 'emergency',
    icon: 'emergency',
    tone: 'emergency',
  },
  {
    path: '/documents',
    label: 'Documents',
    group: 'Library',
    permission: 'documents.view',
    module: 'documents',
    icon: 'documents',
    tone: 'documents',
    bar: true,
  },
  {
    path: '/gallery',
    label: 'Photos',
    group: 'Library',
    permission: 'gallery.view',
    module: 'gallery',
    icon: 'photos',
    tone: 'photos',
    bar: true,
  },
  {
    path: '/insurance',
    label: 'Insurance',
    group: 'Library',
    permission: 'insurance.view',
    module: 'insurance',
    icon: 'insurance',
    tone: 'insurance',
  },
  {
    path: '/vehicles',
    label: 'Vehicles',
    group: 'Library',
    permission: 'vehicles.view',
    module: 'vehicles',
    icon: 'vehicle',
    tone: 'vehicles',
  },
  {
    path: '/property',
    label: 'Property',
    group: 'Library',
    permission: 'property.view',
    module: 'property',
    icon: 'property',
    tone: 'property',
  },
  {
    path: '/inventory',
    label: 'Inventory',
    group: 'Library',
    permission: 'property.view',
    module: 'inventory',
    icon: 'inventory',
    tone: 'inventory',
  },
  {
    path: '/subscriptions',
    label: 'Subscriptions',
    group: 'Library',
    permission: 'subscriptions.view',
    module: 'subscriptions',
    icon: 'renew',
    tone: 'subscriptions',
  },
  {
    path: '/finances',
    label: 'Finances',
    group: 'Library',
    permission: 'finances.view',
    module: 'finances',
    icon: 'wallet',
    tone: 'finances',
  },
  {
    path: '/people',
    label: 'Accounts',
    group: 'Manage',
    permission: 'users.view',
    icon: 'accounts',
    tone: 'plain',
  },
  {
    path: '/activity',
    label: 'Activity',
    group: 'Manage',
    permission: 'audit.view',
    icon: 'activity',
    tone: 'plain',
  },
  {
    path: '/settings',
    label: 'Settings',
    group: 'Manage',
    permission: 'settings.manage',
    icon: 'settings',
    tone: 'plain',
  },
  { path: '/account', label: 'My account', group: 'Manage', icon: 'account', tone: 'plain' },
];

/** Pages for signed-in people. */
const PAGES = [
  [/^\/account$/, (view) => renderAccountPage(view, { user, onUserChange: updateUser })],
  [/^\/settings$/, (view) => renderSettingsPage(view, { onChange: () => showNav('/settings') })],
  [/^\/members$/, (view) => renderMembersPage(view, { user })],
  [/^\/members\/archived$/, (view) => renderMembersPage(view, { user, archived: true })],
  [/^\/members\/new$/, (view) => renderMemberEditPage(view, { user })],
  [/^\/members\/([\da-f-]{36})$/, (view, id) => renderMemberPage(view, { user, id })],
  [/^\/members\/([\da-f-]{36})\/edit$/, (view, id) => renderMemberEditPage(view, { user, id })],
  [/^\/tree$/, (view) => renderTreePage(view, { user })],
  [/^\/documents$/, (view) => renderDocumentsPage(view, { user })],
  [/^\/documents\/trash$/, (view) => renderDocumentsPage(view, { user, trashed: true })],
  [/^\/documents\/new$/, (view) => renderDocumentAddPage(view, { user })],
  [
    /^\/documents\/member\/([\da-f-]{36})$/,
    (view, member) => renderDocumentsPage(view, { user, member }),
  ],
  [/^\/documents\/([\da-f-]{36})$/, (view, id) => renderDocumentPage(view, { user, id })],
  [/^\/documents\/([\da-f-]{36})\/edit$/, (view, id) => renderDocumentEditPage(view, { user, id })],
  [/^\/gallery$/, (view) => renderGalleryPage(view, { user })],
  [/^\/gallery\/trash$/, (view) => renderGalleryPage(view, { user, trashed: true })],
  [/^\/gallery\/new$/, (view) => renderMediaAddPage(view, {})],
  [
    /^\/gallery\/member\/([\da-f-]{36})$/,
    (view, member) => renderGalleryPage(view, { user, member }),
  ],
  [/^\/gallery\/albums$/, (view) => renderAlbumsPage(view, { user })],
  [/^\/gallery\/albums\/new$/, (view) => renderAlbumEditPage(view, {})],
  [
    /^\/gallery\/albums\/([\da-f-]{36})$/,
    (view, albumId) => renderGalleryPage(view, { user, albumId }),
  ],
  [
    /^\/gallery\/albums\/([\da-f-]{36})\/add$/,
    (view, albumId) => renderMediaAddPage(view, { albumId }),
  ],
  [/^\/gallery\/albums\/([\da-f-]{36})\/edit$/, (view, id) => renderAlbumEditPage(view, { id })],
  [/^\/gallery\/([\da-f-]{36})$/, (view, id) => renderMediaPage(view, { user, id })],
  [/^\/gallery\/([\da-f-]{36})\/edit$/, (view, id) => renderMediaEditPage(view, { user, id })],
  [/^\/children$/, (view) => renderChildrenPage(view, { user })],
  [/^\/children\/archived$/, (view) => renderChildrenPage(view, { user, archived: true })],
  [/^\/children\/([\da-f-]{36})\/edit$/, (view, id) => renderChildEditPage(view, { id })],
  [
    /^\/children\/([\da-f-]{36})(?:\/(growth|health|school))?$/,
    (view, id, tab) => renderChildPage(view, { user, id, tab }),
  ],
  [/^\/insurance$/, (view) => renderInsurancePage(view, { user })],
  [/^\/insurance\/ended$/, (view) => renderInsurancePage(view, { user, ended: true })],
  [/^\/insurance\/new$/, (view) => renderPolicyEditPage(view, { user })],
  [/^\/insurance\/([\da-f-]{36})$/, (view, id) => renderPolicyPage(view, { user, id })],
  [/^\/insurance\/([\da-f-]{36})\/edit$/, (view, id) => renderPolicyEditPage(view, { user, id })],
  [/^\/vehicles$/, (view) => renderVehiclesPage(view, { user })],
  [/^\/vehicles\/sold$/, (view) => renderVehiclesPage(view, { user, sold: true })],
  [/^\/vehicles\/new$/, (view) => renderVehicleEditPage(view, { user })],
  [/^\/vehicles\/([\da-f-]{36})$/, (view, id) => renderVehiclePage(view, { user, id })],
  [/^\/vehicles\/([\da-f-]{36})\/edit$/, (view, id) => renderVehicleEditPage(view, { user, id })],
  [/^\/finances$/, (view) => renderFinancesPage(view, { user })],
  [/^\/finances\/former$/, (view) => renderFormerFinancesPage(view)],
  [
    /^\/finances\/(savings|loans|commitments)\/new$/,
    (view, kind) => renderFinanceEditPage(view, { user, kind }),
  ],
  [
    /^\/finances\/(savings|loans|commitments)\/([\da-f-]{36})$/,
    (view, kind, id) => renderFinanceItemPage(view, { user, kind, id }),
  ],
  [
    /^\/finances\/(savings|loans|commitments)\/([\da-f-]{36})\/edit$/,
    (view, kind, id) => renderFinanceEditPage(view, { user, kind, id }),
  ],
  [/^\/contacts$/, (view) => renderContactsPage(view, { user })],
  [/^\/contacts\/former$/, (view) => renderFormerContactsPage(view)],
  [/^\/contacts\/new$/, (view) => renderContactEditPage(view, { user })],
  [/^\/contacts\/([\da-f-]{36})$/, (view, id) => renderContactPage(view, { user, id })],
  [/^\/contacts\/([\da-f-]{36})\/edit$/, (view, id) => renderContactEditPage(view, { user, id })],
  [/^\/calendar$/, (view) => renderCalendarPage(view, { user })],
  [/^\/calendar\/(\d{4}-\d{2})$/, (view, month) => renderCalendarPage(view, { user, month })],
  [/^\/calendar\/year\/(\d{4})$/, (view, year) => renderYearPage(view, { user, year })],
  [/^\/calendar\/cancelled$/, (view) => renderCancelledPage(view)],
  [/^\/calendar\/events\/new$/, (view) => renderEventEditPage(view, { user })],
  [
    /^\/calendar\/events\/new\/(\d{4}-\d{2}-\d{2})$/,
    (view, date) => renderEventEditPage(view, { user, date }),
  ],
  [/^\/calendar\/events\/([\da-f-]{36})$/, (view, id) => renderEventPage(view, { user, id })],
  [
    /^\/calendar\/events\/([\da-f-]{36})\/edit$/,
    (view, id) => renderEventEditPage(view, { user, id }),
  ],
  [/^\/reminders$/, (view) => renderRemindersPage(view, { user })],
  [/^\/emergency$/, (view) => renderEmergencyPage(view, { user })],
  [
    /^\/emergency\/new\/([\da-f-]{36})$/,
    (view, memberId) => renderEmergencyEditPage(view, { user, memberId }),
  ],
  [/^\/emergency\/([\da-f-]{36})$/, (view, id) => renderEmergencyProfilePage(view, { user, id })],
  [
    /^\/emergency\/([\da-f-]{36})\/edit$/,
    (view, id) => renderEmergencyEditPage(view, { user, id }),
  ],
  [/^\/property$/, (view) => renderPropertyPage(view, { user })],
  [/^\/property\/former$/, (view) => renderPropertyPage(view, { user, former: true })],
  [/^\/property\/new$/, (view) => renderPropertyEditPage(view, { user })],
  [/^\/property\/([\da-f-]{36})$/, (view, id) => renderPropertyDetailPage(view, { user, id })],
  [/^\/property\/([\da-f-]{36})\/edit$/, (view, id) => renderPropertyEditPage(view, { user, id })],
  [/^\/inventory$/, (view) => renderInventoryPage(view, { user })],
  [/^\/inventory\/warranties$/, (view) => renderWarrantiesPage(view, { user })],
  [/^\/inventory\/former$/, (view) => renderFormerThingsPage(view)],
  [/^\/inventory\/new$/, (view) => renderAssetEditPage(view, { user })],
  [/^\/inventory\/([\da-f-]{36})$/, (view, id) => renderAssetPage(view, { user, id })],
  [/^\/inventory\/([\da-f-]{36})\/edit$/, (view, id) => renderAssetEditPage(view, { user, id })],
  [/^\/subscriptions$/, (view) => renderSubscriptionsPage(view, { user })],
  [/^\/subscriptions\/former$/, (view) => renderFormerSubscriptionsPage(view)],
  [/^\/subscriptions\/new$/, (view) => renderSubscriptionEditPage(view, { user })],
  [/^\/subscriptions\/([\da-f-]{36})$/, (view, id) => renderSubscriptionPage(view, { user, id })],
  [
    /^\/subscriptions\/([\da-f-]{36})\/edit$/,
    (view, id) => renderSubscriptionEditPage(view, { user, id }),
  ],
  [/^\/notes$/, (view) => renderNotesPage(view, { user })],
  [/^\/notes\/trash$/, (view) => renderNotesPage(view, { user, trashed: true })],
  [/^\/notes\/new$/, (view) => renderNoteEditPage(view, { user })],
  [/^\/notes\/([\da-f-]{36})$/, (view, id) => renderNotePage(view, { user, id })],
  [/^\/notes\/([\da-f-]{36})\/edit$/, (view, id) => renderNoteEditPage(view, { user, id })],
  [/^\/people$/, (view) => renderPeoplePage(view, { user, onUserChange: updateUser })],
  [/^\/people\/([\da-f-]{36})$/, (view, id) => renderPersonPage(view, { user, id })],
  [/^\/activity$/, (view) => renderActivityPage(view)],
];

/**
 * Each page draws into its own element. A slow page that finishes after the user has moved
 * on then draws into a detached element instead of over the new page.
 */
function newView() {
  const view = el('div', { class: 'view entering' });
  main.replaceChildren(view);
  return view;
}

/** Only opening a page is animated, not redrawing it after a change. */
function settle() {
  const view = main.firstElementChild;
  setTimeout(() => view?.classList.remove('entering'), ENTER_MS);
}

function setUser(next) {
  user = next;
  if (!user) bell.update(null);
  nav.hidden = !user;
  userBox.hidden = !user;
  document.body.classList.toggle('signed-in', Boolean(user));
  if (!user) return;
  document
    .getElementById('user-name')
    .replaceChildren(
      avatar({ id: user.id, fullName: user.displayName }),
      el('div', {}, user.displayName, el('div', { class: 'muted' }, ROLE_NAMES[user.role] ?? '')),
    );
}

function updateUser(next) {
  setUser(next);
  suggestInstall();
  navigate();
}

function showNav(path) {
  if (!user) return;
  const links = NAV.filter(
    ({ permission, module }) =>
      (!permission || user.permissions.includes(permission)) &&
      (!module || settings.modules[module]),
  );
  const isCurrent = (link) =>
    link.path === '/' ? ['/', '/login'].includes(path) : path.startsWith(link.path);
  const shown = links.map((link) => ({ ...link, current: isCurrent(link) }));
  drawNavigation(nav, shown);
  // Each section has its own accent.
  const section = shown.find(({ current }) => current) ?? NAV[0];
  main.className = `tone-${section.tone}`;
}

function showLogin(notice) {
  renderLoginPage(newView(), { notice, onLogin: updateUser });
}

function showProblem(error) {
  if (error.code === 'OFFLINE') return showOffline();
  const content = [
    el('p', { class: 'lead', role: 'alert' }, error.message),
    el('p', { class: 'links' }, el('a', { href: '#/' }, 'Go to the start page')),
  ];
  const title = 'This page cannot be shown';
  newView().append(
    ...(user ? [pageHeader({ title }), ...content] : [gate(el('h1', {}, title), ...content)]),
  );
}

/** Instead of a page. Nothing private is kept on the device, so there is nothing to show. */
function showOffline() {
  closeNotice('network');
  const title = 'You are offline';
  const content = [
    el(
      'p',
      { class: 'lead', role: 'alert' },
      'The server cannot be reached. Family Vault keeps no private information on this device, so pages open again when the connection is back.',
    ),
    el('button', { type: 'button', onclick: openAgain }, 'Try again'),
  ];
  const view = newView();
  view.classList.add('offline');
  view.append(
    ...(user ? [pageHeader({ title }), ...content] : [gate(el('h1', {}, title), ...content)]),
  );
}

const openAgain = () => (started ? navigate() : start());

/** Changes the address without adding history or triggering `route` again. */
const replaceAddress = (hash) => history.replaceState(null, '', hash);

function finishAndLogIn(notice) {
  setUser(null);
  replaceAddress('#/login');
  showLogin(notice);
}

/** Reads the secret from an emailed link and removes it from the address and history. */
function takeToken(path, query) {
  const token = new URLSearchParams(query).get('token');
  replaceAddress(`#${path}`);
  return token;
}

/** Pages that need no login. All others show the login form until someone is logged in. */
const OPEN_PAGES = ['/status', '/forgot', '/reset', '/invite'];
const whereAmI = () => {
  const path = location.hash.slice(1).split('?')[0] || '/';
  return {
    path: user || OPEN_PAGES.includes(path) ? path : '/login',
    permissions: user?.permissions,
  };
};

async function route() {
  const [address, query] = location.hash.slice(1).split('?');
  const path = address || '/';
  showNav(path);
  bell.update(user);
  const view = newView();

  if (path === '/status') return renderStatusPage(view);
  if (path === '/forgot') return renderForgotPage(view);
  if (path === '/reset') {
    const token = takeToken(path, query);
    if (!token) return renderForgotPage(view);
    const onDone = () => finishAndLogIn('Password changed. Log in with your new password.');
    return renderResetPage(view, { token, onDone });
  }
  if (path === '/invite') {
    const token = takeToken(path, query);
    if (!token) return showLogin();
    // Whoever is logged in here is not the invited person.
    if (user) return showProblem(new Error('Log out first, then open the invitation link again.'));
    const onDone = () => finishAndLogIn('Account created. You can log in now.');
    return renderInvitePage(view, { token, onDone });
  }

  if (!started) return showOffline();
  if (!user) return showLogin();
  for (const [pattern, render] of PAGES) {
    const match = pattern.exec(path);
    if (match) return render(view, ...match.slice(1));
  }
  return renderDashboardPage(view, { user });
}

const navigate = () => route().catch(showProblem).finally(settle);

logoutButton.addEventListener('click', async () => {
  try {
    await logout();
  } catch {
    // Do not pretend: the session still exists on the server.
    logoutButton.textContent = 'Log out failed. Try again';
    return;
  }
  // A full reload clears everything this page had in memory.
  location.replace('/');
});

window.addEventListener('session-ended', () => {
  // After the failed page or form has finished handling its own error.
  setTimeout(() => finishAndLogIn('You were logged out. Please log in again.'));
});
window.addEventListener('hashchange', navigate);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());

document.getElementById('tools').append(bell.element, guideButton(whereAmI), themePicker());

/** Asks the server for the settings and who is logged in, then opens the page. */
async function start() {
  const [, session] = await Promise.allSettled([loadSettings(), getSessionUser()]);
  if (session.status === 'fulfilled') setUser(session.value);
  // After another problem of the server the login form will show the message.
  started = session.reason?.code !== 'OFFLINE';
  await navigate();
}

if (!(await startNewestVersion())) {
  watchNetwork(() => {
    // Only an offline page is opened again. A form stays as it is.
    if (main.querySelector('.offline')) openAgain();
  });
  await start();
  watchVersions();
}
