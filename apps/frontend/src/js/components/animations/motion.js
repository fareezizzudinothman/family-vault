/** Some people get dizzy from movement and say so in their device settings. */
export const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const DURATION = 700;

/** Counts up to `value` once. The text is always right in the end, even in a hidden tab. */
export function countUp(node, value, show = String) {
  node.textContent = show(value);
  if (prefersStill() || document.hidden || value <= 0) return node;
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min(1, Math.max(0, (now - start) / DURATION));
    const eased = 1 - (1 - progress) ** 3;
    node.textContent = show(progress === 1 ? value : Math.round(value * eased));
    if (progress < 1) requestAnimationFrame(step);
  };
  node.textContent = show(0);
  requestAnimationFrame(step);
  // Frames stop when the tab is hidden halfway.
  setTimeout(() => (node.textContent = show(value)), DURATION + 100);
  return node;
}
