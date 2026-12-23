import { renderAccountPage } from '../pages/account.page.js';
import { renderLoginPage } from '../pages/login.page.js';
import { renderForgotPage, renderResetPage } from '../pages/password.page.js';
import { renderStatusPage } from '../pages/status.page.js';
import { getSessionUser, logout } from './services/auth.service.js';

const main = document.getElementById('main');
const logoutButton = document.getElementById('logout');
let user = null;

function setUser(next) {
  user = next;
  logoutButton.hidden = !user;
}

function showStart(notice) {
  if (user) {
    renderAccountPage(main, {
      user,
      onUserChange: (next) => {
        setUser(next);
        showStart();
      },
    });
    return;
  }
  renderLoginPage(main, {
    notice,
    onLogin: (next) => {
      setUser(next);
      showStart();
    },
  });
}

/** Changes the address without adding history or triggering `route` again. */
const replaceAddress = (hash) => history.replaceState(null, '', hash);

function route() {
  const [path, query] = location.hash.slice(1).split('?');
  switch (path) {
    case '/status':
      renderStatusPage(main);
      break;
    case '/forgot':
      renderForgotPage(main);
      break;
    case '/reset': {
      const token = new URLSearchParams(query).get('token');
      // Keep the token out of the address bar and browser history.
      replaceAddress('#/reset');
      if (!token) {
        renderForgotPage(main);
        break;
      }
      renderResetPage(main, {
        token,
        onDone: () => {
          setUser(null);
          replaceAddress('#/login');
          showStart('Password changed. Log in with your new password.');
        },
      });
      break;
    }
    default:
      showStart();
  }
}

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
  setUser(null);
  replaceAddress('#/login');
  // After the failed form has finished handling its own error.
  setTimeout(() => showStart('You were logged out. Please log in again.'));
});
window.addEventListener('hashchange', route);

try {
  setUser(await getSessionUser());
} catch {
  // Server or database problem: the login form will show the message.
}
route();
