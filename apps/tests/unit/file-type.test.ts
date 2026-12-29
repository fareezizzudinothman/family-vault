import { describe, expect, it } from 'vitest';
import {
  detectFileType,
  FILE_TYPES,
  isInline,
} from '../../backend/src/services/storage/file-type.js';

const detect = (name: string, data: Buffer | string) => {
  const bytes = Buffer.from(data as string);
  return detectFileType(name, bytes, bytes);
};
const zip = (entry: string) => Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.from(entry)]);
const oldOffice = Buffer.from('d0cf11e0a1b11ae1', 'hex');

describe('detectFileType', () => {
  it.each<[string, Buffer | string]>([
    ['a.PDF', '%PDF-1.7'],
    ['a.jpg', Buffer.from('ffd8ffe0', 'hex')],
    ['a.jpeg', Buffer.from('ffd8ffe1', 'hex')],
    ['a.png', Buffer.from('89504e470d0a1a0a', 'hex')],
    ['a.webp', 'RIFF0000WEBPVP8 '],
    ['a.heic', '\0\0\0\x18ftypheic'],
    ['a.txt', 'Selamat pagi – 早安'],
    ['a.csv', 'a,b\n1,2'],
    ['a.docx', zip('word/document.xml')],
    ['a.xlsx', zip('xl/workbook.xml')],
    ['a.pptx', zip('ppt/presentation.xml')],
    ['a.odt', zip('mimetypeapplication/vnd.oasis.opendocument.text')],
    ['a.ods', zip('mimetypeapplication/vnd.oasis.opendocument.spreadsheet')],
    ['a.doc', oldOffice],
    ['a.xls', oldOffice],
  ])('accepts %s', (name, data) => {
    const extension = name.slice(2).toLowerCase();
    expect(detect(name, data)).toEqual({ ...FILE_TYPES[extension], extension });
  });

  it.each<[string, Buffer | string]>([
    ['a.pdf', 'MZ'],
    ['a.jpg', '%PDF-1.7'],
    ['a.docx', zip('xl/workbook.xml')],
    ['a.docx', zip('evil.exe')],
    ['a.txt', Buffer.from([65, 0, 66])],
    ['a.txt', Buffer.from([0xff, 0xfe, 0x41])],
    ['a.html', '<p>'],
    ['a.svg', '<svg/>'],
    ['a.exe', 'MZ'],
    ['a.constructor', 'x'],
    ['pdf', '%PDF-1.7'],
  ])('refuses %s with other contents', (name, data) => {
    expect(detect(name, data)).toBeUndefined();
  });

  it('accepts text cut in the middle of a character', () => {
    expect(detect('a.txt', Buffer.from('é').subarray(0, 1))).toBeDefined();
  });

  it('shows only harmless types inside the browser', () => {
    expect(isInline('application/pdf')).toBe(true);
    expect(isInline('application/msword')).toBe(false);
    expect(isInline('text/html')).toBe(false);
  });
});
