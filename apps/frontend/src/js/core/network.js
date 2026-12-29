/** Tells when the server cannot be reached and when it is back. */
import { closeNotice, notice } from '../components/toast/toast.js';
import { request } from './api.js';

const RETRY_MS = 15_000;
let lost = false;

/** `onBack` runs after every interruption. */
export function watchNetwork(onBack) {
  // api.js reports every request that got no answer.
  window.addEventListener('server-unreachable', connectionLost);
  window.addEventListener('offline', connectionLost);
  window.addEventListener('online', () => checkConnection());
  setInterval(() => {
    if (lost && !document.hidden) checkConnection();
  }, RETRY_MS);

  function connectionLost() {
    if (lost) return;
    lost = true;
    notice('network', 'No connection. What you typed is still here, but cannot be saved now.', [
      ['Try again', checkConnection],
    ]);
  }

  async function checkConnection() {
    if (!lost) return;
    try {
      await request('/health/live');
    } catch {
      return;
    }
    if (!lost) return;
    lost = false;
    closeNotice('network');
    onBack();
  }
}
