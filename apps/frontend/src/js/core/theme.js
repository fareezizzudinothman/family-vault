/** The colours are in tokens.css (navy) and themes.css. */
export const COLOURS = [
  ['navy', 'Navy'],
  ['forest', 'Forest'],
  ['ocean', 'Ocean'],
  ['plum', 'Plum'],
  ['clay', 'Clay'],
  ['graphite', 'Graphite'],
];
export const MODES = [
  ['auto', 'Automatic'],
  ['light', 'Light'],
  ['dark', 'Dark'],
];
const SCHEMES = { system: 'light dark', light: 'light', dark: 'dark' };
/** Also read by theme-start.js. */
const KEY = 'theme';

const known = (options, value) => (options.some(([key]) => key === value) ? value : options[0][0]);
/** What "Automatic" follows: the setting for everyone, or else the device. */
let shared = 'system';
let chosen = read();

function read() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY));
  } catch {
    // Blocked or damaged: start again with the normal colours.
  }
  return { colour: known(COLOURS, saved?.colour), mode: known(MODES, saved?.mode) };
}

export const currentTheme = () => chosen;

export function applyTheme(setting = shared) {
  shared = setting;
  const root = document.documentElement;
  root.dataset.theme = chosen.colour;
  root.style.colorScheme = SCHEMES[chosen.mode] ?? SCHEMES[shared];
  colourBrowser();
}

/** The bar around the page, above all in the installed app, has the colour of the header. */
function colourBrowser() {
  const meta = document.querySelector('meta[name="theme-color"]');
  meta.style.color = 'var(--side)';
  meta.content = getComputedStyle(meta).color;
}

/** Changes the colour or the mode, for this browser only. */
export function chooseTheme(change) {
  chosen = { ...chosen, ...change };
  applyTheme();
  try {
    localStorage.setItem(KEY, JSON.stringify(chosen));
  } catch {
    // It then only lasts until the page is closed.
  }
}
