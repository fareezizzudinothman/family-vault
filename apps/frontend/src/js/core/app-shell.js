/**
 * The service worker (`public/sw.js`) and new versions. A page keeps the version it was
 * opened with until it is loaded again, so nothing changes while someone is typing.
 */
import { closeNotice, notice } from '../components/toast/toast.js';

const CHECK_MS = 60 * 60_000;
const SWITCH_MS = 3_000;
/** Missing when the address is not secure, or when the browser blocks it. */
const workers = navigator.serviceWorker;
let reloading = false;

/** Makes a waiting version the current one. Resolves to false if that did not work in time. */
function activate(worker) {
  return new Promise((resolve) => {
    workers.addEventListener('controllerchange', () => resolve(true), { once: true });
    setTimeout(() => resolve(false), SWITCH_MS);
    worker.postMessage('activate');
  });
}

/**
 * Call it before anything is shown: nothing can be lost yet, so a version that was already
 * downloaded is used at once. Resolves to true when the page is about to load again.
 */
export async function startNewestVersion() {
  const waiting = (await workers?.getRegistration().catch(() => undefined))?.waiting;
  if (!waiting || !workers.controller) return false;
  reloading = await activate(waiting);
  if (reloading) location.reload();
  return reloading;
}

/** Keeps the app on the device and tells when a newer version is ready. */
export async function watchVersions() {
  if (!workers) return;
  const hadVersion = Boolean(workers.controller);
  // Another window has switched to the new version.
  workers.addEventListener('controllerchange', () => {
    if (hadVersion && !reloading) offerReload(() => location.reload());
  });
  // Some browsers refuse. The app also works without it, only not offline.
  const registration = await workers
    .register('/sw.js', { updateViaCache: 'none' })
    .catch(() => undefined);
  if (!registration) return;

  const offer = (worker) => {
    // The very first version is not news.
    if (!workers.controller) return;
    offerReload(async () => {
      reloading = true;
      await activate(worker);
      location.reload();
    });
  };
  if (registration.waiting) offer(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') offer(worker);
    });
  });

  // An installed app can stay open for weeks.
  let checked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - checked < CHECK_MS) return;
    checked = Date.now();
    registration.update().catch(() => {});
  });
}

function offerReload(reload) {
  notice('version', 'A new version is ready. Save your work first.', [
    ['Update now', reload],
    ['Later', () => closeNotice('version')],
  ]);
}

/** The version this page is running, for example `0.17.0 (1a2b3c4d5e6f)`. */
export async function appVersion() {
  const { version, build } = await (await fetch('/version.json')).json();
  return `${version} (${build})`;
}
