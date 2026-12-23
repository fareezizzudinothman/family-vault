import { form } from '../js/components/form.js';
import { loadSettings, settings as shown } from '../js/core/settings.js';
import * as api from '../js/services/settings.service.js';
import { el } from '../js/utils/dom.js';
import { formatSize } from '../js/utils/format.js';

const MODULE_NAMES = {
  familyTree: 'Family tree',
  documents: 'Documents',
  gallery: 'Photos and videos',
  children: 'Children',
  insurance: 'Insurance',
};
const ON_OFF = [
  ['on', 'On'],
  ['off', 'Off'],
];
const CURRENCIES = ['MYR', 'SGD', 'IDR', 'BND', 'THB', 'USD', 'EUR', 'GBP', 'AUD', 'SAR'];

const section = (title, ...content) =>
  el('section', { class: 'card' }, el('h2', {}, title), ...content);
const facts = (rows) =>
  el(
    'dl',
    { class: 'facts' },
    ...rows.flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, String(value))]),
  );

export async function renderSettingsPage(container, { onChange }) {
  const [loaded, system] = await Promise.all([api.getSettings(), api.getSystem()]);
  let { settings, version } = loaded;

  /** Saves one part. The others are sent as they were loaded. */
  const save = async (name, values, notice) => {
    notice.textContent = 'Saving…';
    try {
      await api.saveSettings(version, { ...settings, [name]: values });
      ({ settings, version } = await api.getSettings());
      await loadSettings();
    } catch (error) {
      notice.textContent = '';
      throw withoutPrefix(error, `settings.${name}.`);
    }
    onChange();
    notice.textContent = 'Saved.';
  };
  const part = (title, name, intro, fields, read = (values) => values) => {
    const notice = el('p', { class: 'success', role: 'status' });
    return section(
      title,
      ...(intro ? [el('p', { class: 'muted' }, intro)] : []),
      form({
        fields: fields.map((field) => ({ value: settings[name][field.name], ...field })),
        submitLabel: `Save ${title.toLowerCase()}`,
        onSubmit: (values) => save(name, read(values), notice),
      }),
      notice,
    );
  };

  const currencies = [...new Set([...CURRENCIES, settings.general.currency])];
  const timezones = [
    ...new Set([settings.general.timezone, 'UTC', ...Intl.supportedValuesOf('timeZone')]),
  ].sort();

  container.replaceChildren(
    el('h1', {}, 'Settings'),
    el('p', { class: 'lead' }, 'These apply to everyone who uses this app.'),
    part('General', 'general', null, [
      { name: 'appName', label: 'Name of the app', maxlength: '40' },
      { name: 'timezone', label: 'Time zone', options: timezones.map((zone) => [zone, zone]) },
      {
        name: 'dateFormat',
        label: 'Date format',
        options: [
          ['auto', 'As set on each device'],
          ['dmy', '31 Dec 2026'],
          ['mdy', 'Dec 31, 2026'],
          ['ymd', '2026-12-31'],
        ],
      },
      {
        name: 'currency',
        label: 'Currency',
        hint: 'Used once insurance, vehicles and finances are available.',
        options: currencies.map((code) => [code, code]),
      },
      {
        name: 'theme',
        label: 'Appearance',
        options: [
          ['system', 'As set on each device'],
          ['light', 'Light'],
          ['dark', 'Dark'],
        ],
      },
    ]),
    logoSection(onChange),
    part(
      'Modules',
      'modules',
      'Turning a module off hides it for everyone. Its data is kept.',
      Object.entries(MODULE_NAMES).map(([name, label]) => ({
        name,
        label,
        options: ON_OFF,
        value: settings.modules[name] ? 'on' : 'off',
      })),
      (values) => {
        const next = Object.fromEntries(
          Object.entries(values).map(([name, value]) => [name, value === 'on']),
        );
        const off = Object.keys(next).filter((name) => settings.modules[name] && !next[name]);
        const names = off.map((name) => MODULE_NAMES[name]).join(', ');
        if (off.length && !window.confirm(`Turn off ${names} for everyone? No data is deleted.`)) {
          throw new Error('Nothing was changed.');
        }
        return next;
      },
    ),
    part(
      'Uploads',
      'uploads',
      null,
      [
        { name: 'maxFileSizeMb', label: 'Largest file, in MB', type: 'number', min: 1, max: 2048 },
        {
          name: 'maxVideoSizeMb',
          label: 'Largest video, in MB',
          type: 'number',
          min: 1,
          max: 10240,
        },
        {
          name: 'extensions',
          label: 'Allowed document types',
          value: settings.uploads.extensions.join(', '),
          hint: `Possible: ${loaded.supportedExtensions.join(', ')}`,
        },
      ],
      ({ extensions, ...sizes }) => ({
        ...sizes,
        extensions: extensions
          .toLowerCase()
          .split(/[\s,.]+/)
          .filter(Boolean),
      }),
    ),
    part('Security', 'security', 'Activity is always logged.', [
      {
        name: 'sessionIdleMinutes',
        label: 'Log out after this many minutes without use',
        type: 'number',
        min: 5,
        max: 1440,
      },
      {
        name: 'sessionMaxHours',
        label: 'Longest login, in hours',
        type: 'number',
        min: 1,
        max: 720,
        hint: 'Applies from the next login.',
      },
      {
        name: 'passwordMin',
        label: 'Shortest password, in characters',
        type: 'number',
        min: 12,
        max: 64,
        hint: 'Applies to new passwords. Existing ones keep working.',
      },
    ]),
    storageSection(system),
    databaseSection(system.database),
  );
}

/** The server names fields by their full place, the form by their own name. */
function withoutPrefix(error, prefix) {
  if (!error.fields) return error;
  error.fields = Object.fromEntries(
    Object.entries(error.fields).map(([name, message]) => [
      name.replace(prefix, '').replace(/\..*$/, ''),
      message,
    ]),
  );
  return error;
}

function logoSection(onChange) {
  const error = el('p', { class: 'field-error', role: 'alert' });
  const input = el('input', {
    type: 'file',
    id: 'logo',
    accept: 'image/jpeg,image/png,image/webp',
  });
  const remove = el('button', { type: 'button', class: 'secondary' }, 'Remove logo');
  remove.hidden = !shown.logo;

  const change = async (work) => {
    error.textContent = '';
    try {
      await work();
      await loadSettings();
      remove.hidden = !shown.logo;
      onChange();
    } catch (problem) {
      error.textContent = problem.message;
    }
    input.value = '';
  };
  input.addEventListener('change', () => {
    const [file] = input.files;
    if (file) change(() => api.setLogo(file));
  });
  remove.addEventListener('click', () => change(api.removeLogo));
  return section(
    'Logo',
    el('div', { class: 'field' }, el('label', { for: 'logo' }, 'Choose a picture'), input, error),
    remove,
  );
}

function storageSection({ storage, move }) {
  const usage = storage.usage ?? [];
  const total = usage.reduce((sum, { bytes }) => sum + bytes, 0);
  const progress = el('p', { role: 'status' });
  const next = el('div');

  async function follow() {
    try {
      const state = await api.getMove();
      if (state.status === 'copying') {
        progress.textContent = `Copying and checking: ${state.copied} of ${state.total} files…`;
        // Stops by itself when the page is left.
        if (progress.isConnected) setTimeout(follow, 1000);
      } else {
        progress.textContent = state.message;
      }
    } catch (error) {
      progress.textContent = error.message;
    }
  }

  const folderForm = form({
    submitLabel: 'Check folder',
    fields: [
      {
        name: 'path',
        label: 'Move files to another folder',
        placeholder: '/mnt/disk/family-vault',
        autocomplete: 'off',
        hint: 'An empty folder that already exists on the server.',
      },
    ],
    onSubmit: async ({ path }) => {
      next.replaceChildren();
      progress.textContent = '';
      const result = await api.checkFolder(path);
      const confirm = async () => {
        next.replaceChildren();
        try {
          await api.moveStorage(result.path);
          await follow();
        } catch (error) {
          progress.textContent = error.message;
        }
      };
      next.replaceChildren(
        el(
          'p',
          {},
          `${result.files} files (${formatSize(result.bytes)}) will be copied to ${result.path}, ` +
            `which has ${formatSize(result.freeBytes)} free. The files in the current folder stay. ` +
            'Nobody can add files until it is finished.',
        ),
        el('button', { type: 'button', onclick: confirm }, 'Copy and switch'),
      );
    },
  });
  if (move.status !== 'idle') follow();

  return section(
    'File storage',
    facts([
      ['Status', storage.ok ? 'Working' : 'Not available'],
      ['Folder', storage.root],
      ['Used', formatSize(total)],
      ...usage.map(({ folder, files, bytes }) => [folder, `${files} files, ${formatSize(bytes)}`]),
      ...(storage.ok ? [['Free on disk', formatSize(storage.freeBytes)]] : []),
    ]),
    el('hr'),
    folderForm,
    next,
    progress,
  );
}

function databaseSection(database) {
  const list = el('div');
  const result = el('p', { class: 'success', role: 'status' });
  const show = (d) =>
    list.replaceChildren(
      facts([
        ['Status', d.status === 'up' ? 'Connected' : 'Not available'],
        ['Server', `${d.host}:${d.port}`],
        ['Database', d.name],
        ['User', d.user],
        ['PostgreSQL', d.version ?? 'Unknown'],
        ['Connections', `${d.pool.total} open, ${d.pool.idle} idle, ${d.pool.waiting} waiting`],
      ]),
    );
  const test = async () => {
    result.textContent = 'Testing…';
    try {
      const { database: now } = await api.getSystem();
      show(now);
      result.textContent =
        now.status === 'up' ? `Working. Answered in ${now.latencyMs} ms.` : 'Not available.';
    } catch (error) {
      result.textContent = error.message;
    }
  };
  show(database);
  return section(
    'Database',
    list,
    el('p', { class: 'muted' }, 'Change these in the .env file on the server.'),
    el('button', { type: 'button', class: 'secondary', onclick: test }, 'Test connection'),
    result,
  );
}
