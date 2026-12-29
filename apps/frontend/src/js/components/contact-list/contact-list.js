import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';

export const callAddress = (number) => `tel:${number.replace(/[^\d+]/g, '')}`;
/** WhatsApp wants the number with its country code, but only the digits. */
export const chatAddress = (number) => `https://wa.me/${number.replace(/\D/g, '')}`;
/** For links that leave the app. The other page learns nothing about this one. */
export const OUTSIDE = { target: '_blank', rel: 'noopener noreferrer' };

const reach = (href, symbol, label, more) =>
  el('a', { class: 'reach', href, 'aria-label': label, title: label, ...more }, icon(symbol));

/**
 * People and places to call, write or email. `contacts`: [{ name, detail, href, phone,
 * otherPhone, whatsapp, email }]. `href` leads to more about them, and `detail` is a short
 * text such as "Doctor".
 */
export const contactList = (contacts) =>
  el(
    'ul',
    { class: 'list contact-list' },
    ...contacts.map(({ name, detail, href, phone, otherPhone, whatsapp, email }) =>
      el(
        'li',
        { class: 'contact' },
        el(
          'div',
          {},
          href ? el('a', { class: 'contact-name', href }, name) : el('strong', {}, name),
          ...(detail ? [el('div', { class: 'muted' }, detail)] : []),
          ...[phone, otherPhone]
            .filter(Boolean)
            .map((number) => el('div', { class: 'contact-number' }, number)),
        ),
        el(
          'div',
          { class: 'contact-reach' },
          ...(phone ? [reach(callAddress(phone), 'phone', `Call ${name}`)] : []),
          ...(whatsapp ? [reach(chatAddress(whatsapp), 'chat', `WhatsApp ${name}`, OUTSIDE)] : []),
          ...(email ? [reach(`mailto:${email}`, 'mail', `Email ${name}`)] : []),
        ),
      ),
    ),
  );
