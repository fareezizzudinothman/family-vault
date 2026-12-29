import { mediaUrl } from '../../services/gallery.service.js';
import { el } from '../../utils/dom.js';

const SECONDS = 5;

/** Shows photos over the whole screen. Arrow keys move, Escape closes. */
export function openSlideshow(photos) {
  let index = 0;
  let timer = null;
  const image = el('img', { alt: '' });
  const caption = el('p', { class: 'slide-caption', 'aria-live': 'polite' });
  const line = el(
    'div',
    { class: 'slide-line', 'aria-hidden': 'true' },
    ...photos.map(() => el('span')),
  );
  const button = (label, onclick, name) =>
    el('button', { type: 'button', onclick, 'aria-label': name }, label);
  const play = button('Pause', toggle);

  const dialog = el(
    'dialog',
    { class: 'slideshow', 'aria-label': 'Slideshow' },
    image,
    caption,
    line,
    el(
      'div',
      { class: 'slide-controls' },
      button('‹', () => move(-1), 'Previous photo'),
      play,
      button('›', () => move(1), 'Next photo'),
      button('Close', () => dialog.close()),
    ),
  );

  function show() {
    const photo = photos[index];
    image.src = mediaUrl(photo.id, 'preview');
    image.alt = photo.caption ?? 'Photo without a caption';
    caption.textContent = [photo.caption, `${index + 1} of ${photos.length}`]
      .filter(Boolean)
      .join(' · ');
    [...line.children].forEach((stop, i) => stop.classList.toggle('done', i <= index));
    // Starts the entrance again for the new photo.
    image.replaceWith(image);
    // Loads the next one early, so it appears at once.
    new Image().src = mediaUrl(photos[(index + 1) % photos.length].id, 'preview');
  }
  function move(step) {
    index = (index + step + photos.length) % photos.length;
    show();
    if (timer) start();
  }
  function start() {
    clearInterval(timer);
    timer = setInterval(() => move(1), SECONDS * 1000);
    play.textContent = 'Pause';
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    play.textContent = 'Play';
  }
  function toggle() {
    if (timer) stop();
    else start();
  }

  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') move(1);
    if (event.key === 'ArrowLeft') move(-1);
  });
  const close = () => dialog.close();
  window.addEventListener('hashchange', close);
  dialog.addEventListener('close', () => {
    stop();
    window.removeEventListener('hashchange', close);
    dialog.remove();
  });
  document.body.append(dialog);
  dialog.showModal();
  show();
  start();
}
