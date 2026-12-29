/** Installing the app on a phone or computer. The browser decides whether it is possible. */
import { closeNotice, notice } from '../components/toast/toast.js';

const KEY = 'install-asked';
let offered = null;
const listeners = new Set();

window.addEventListener('beforeinstallprompt', (event) => {
  // The app asks at a better moment.
  event.preventDefault();
  offered = event;
  changed();
});
window.addEventListener('appinstalled', () => {
  offered = null;
  closeNotice('install');
  changed();
});
const changed = () => listeners.forEach((listener) => listener());

const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
/** Safari has no install window. An iPad says it is a Mac, but has a touch screen. */
const isApple = () =>
  /iPhone|iPad/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** @returns {'installed' | 'ready' | 'apple' | 'insecure' | 'other'} */
export function installState() {
  if (isInstalled()) return 'installed';
  if (offered) return 'ready';
  if (!window.isSecureContext) return 'insecure';
  return isApple() ? 'apple' : 'other';
}

/** Calls `listener` when the state changes, until its element has left the page. */
export function onInstallChange(element, listener) {
  const run = () => (element.isConnected ? listener() : listeners.delete(run));
  listeners.add(run);
}

/** Opens the window of the browser. It can be used only once. */
export async function install() {
  const event = offered;
  offered = null;
  await event?.prompt();
  await event?.userChoice;
  changed();
}

/** Asks once on a phone, after logging in. Later it is under My account. */
export function suggestInstall() {
  const state = installState();
  if (!['ready', 'apple'].includes(state) || !matchMedia('(pointer: coarse)').matches) return;
  try {
    if (localStorage.getItem(KEY)) return;
    localStorage.setItem(KEY, 'yes');
  } catch {
    // It could not be remembered, so it would ask every time.
    return;
  }
  const act = {
    ready: ['Install', install],
    apple: ['Show how', () => (location.hash = '#/account')],
  }[state];
  notice('install', 'Use Family Vault like an app, with its own symbol?', [
    [
      act[0],
      () => {
        closeNotice('install');
        act[1]();
      },
    ],
    ['Not now', () => closeNotice('install')],
  ]);
}
