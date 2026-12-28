---
name: animations
description: Add or change movement in the Family Vault interface, such as page entrances, counting numbers, hover effects and the house scene. Use when something should be animated, feels slow, or moves when it should not.
---

# Animations

Code: `frontend/src/js/components/animations/animations.css`, `js/components/animations/motion.js` (`countUp`), `js/components/animations/house-scene.js`.

- Every animation is inside `prefers-reduced-motion: no-preference`, in `animations.css`. JavaScript checks `prefersStill()`.
- Normal styles are the final state, so nothing is lost when an animation does not run.
- Page entrances use the class `entering`, which `main.js` removes after a second (`ENTER_MS`). Saving does not replay them.
- Animate only `transform` and `opacity` where possible. Keep it under a second.
- The security policy blocks `style` attributes. Set styles through `node.style`.

- Animated lines need `pathLength: 1` on the path, so `draw` works for any length.

Test: "nothing moves on request" in `tests/e2e/insurance.spec.ts`.
