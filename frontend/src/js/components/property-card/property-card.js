import { mediaUrl } from '../../services/gallery.service.js';
import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';

/** A photo, or a symbol when there is none. */
export const cover = (id, symbol, kind = 'thumbnail') =>
  el(
    'span',
    { class: 'cover' },
    id ? el('img', { src: mediaUrl(id, kind), alt: '', loading: 'lazy' }) : icon(symbol),
  );

/** A property with its photo. `chips` are elements, `figure` is for example its value. */
export const propertyCard = ({ href, coverId, title, details, figure, chips }) =>
  el(
    'li',
    { class: 'property' },
    cover(coverId, 'home', 'preview'),
    el(
      'div',
      { class: 'property-text' },
      el('a', { class: 'person-link', href }, title),
      ...(details ? [el('div', { class: 'person-line' }, details)] : []),
      el(
        'div',
        { class: 'property-foot' },
        el('strong', {}, figure ?? ''),
        el('span', { class: 'chips' }, ...chips),
      ),
    ),
  );
