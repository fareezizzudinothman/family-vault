/* Runs before anything is drawn. Everything else about themes is in core/theme.js. */
try {
  const { colour, mode } = JSON.parse(localStorage.getItem('theme')) ?? {};
  if (colour) document.documentElement.dataset.theme = colour;
  if (mode === 'light' || mode === 'dark') document.documentElement.style.colorScheme = mode;
} catch {
  // Storage is blocked or damaged: the normal colours are used.
}
