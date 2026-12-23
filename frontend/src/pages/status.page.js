import { getSystemStatus } from '../js/services/health.service.js';
import { el } from '../js/utils/dom.js';

const PARTS = [
  ['server', 'Server'],
  ['database', 'Database'],
  ['storage', 'File storage'],
];

function statusRow(label, isUp) {
  const [text, className] =
    isUp === undefined
      ? ['Unknown', '']
      : isUp
        ? ['Working', 'status-up']
        : ['Not available', 'status-down'];
  return el(
    'div',
    { class: 'status-row' },
    el('dt', {}, label),
    el('dd', { class: className }, text),
  );
}

export function renderStatusPage(container) {
  const summary = el('p', { class: 'lead', role: 'status' }, 'Checking…');
  const list = el('dl', { class: 'status-list' });
  const button = el('button', { type: 'button', onclick: refresh }, 'Check again');

  async function refresh() {
    button.disabled = true;
    summary.textContent = 'Checking…';
    const status = await getSystemStatus();
    list.replaceChildren(...PARTS.map(([key, label]) => statusRow(label, status[key])));
    summary.textContent = PARTS.every(([key]) => status[key])
      ? 'Everything is working.'
      : 'Something needs attention.';
    button.disabled = false;
  }

  container.replaceChildren(el('h1', {}, 'System status'), summary, list, button);
  return refresh();
}
