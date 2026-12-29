import { gate } from '../js/components/gate/gate.js';
import { getSystemStatus } from '../js/services/health.service.js';
import { el } from '../js/utils/dom.js';

const PARTS = [
  ['server', 'Server'],
  ['database', 'Database'],
  ['storage', 'File storage'],
];

const STATES = {
  up: ['Working', 'status-up'],
  down: ['Not available', 'status-down'],
  setup_needed: ['Setup needed', 'status-down'],
};

function statusRow(label, state) {
  const [text, className] = STATES[state] ?? ['Unknown', ''];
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

  const back = el('p', { class: 'links' }, el('a', { href: '#/' }, 'Back'));

  async function refresh() {
    button.disabled = true;
    summary.textContent = 'Checking…';
    const status = await getSystemStatus();
    list.replaceChildren(...PARTS.map(([key, label]) => statusRow(label, status[key])));
    summary.textContent = PARTS.every(([key]) => status[key] === 'up')
      ? 'Everything is working.'
      : 'Something needs attention.';
    button.disabled = false;
  }

  container.replaceChildren(gate(el('h1', {}, 'System status'), summary, list, button, back));
  return refresh();
}
