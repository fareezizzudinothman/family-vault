import path from 'node:path';
import { TextDecoder } from 'node:util';

export interface FileType {
  mime: string;
  /** Can a browser show it without running anything from it? */
  inline: boolean;
}

const OFFICE = 'application/vnd.openxmlformats-officedocument';
const type = (mime: string, inline = false): FileType => ({ mime, inline });

/** Accepted extensions. Formats that can contain scripts, such as HTML and SVG, are left out. */
export const FILE_TYPES: Record<string, FileType> = {
  pdf: type('application/pdf', true),
  jpg: type('image/jpeg', true),
  jpeg: type('image/jpeg', true),
  png: type('image/png', true),
  webp: type('image/webp', true),
  heic: type('image/heic'),
  txt: type('text/plain', true),
  csv: type('text/csv'),
  docx: type(`${OFFICE}.wordprocessingml.document`),
  xlsx: type(`${OFFICE}.spreadsheetml.sheet`),
  pptx: type(`${OFFICE}.presentationml.presentation`),
  odt: type('application/vnd.oasis.opendocument.text'),
  ods: type('application/vnd.oasis.opendocument.spreadsheet'),
  doc: type('application/msword'),
  xls: type('application/vnd.ms-excel'),
};

export const isInline = (mime: string) =>
  Object.values(FILE_TYPES).some((known) => known.mime === mime && known.inline);

export interface MediaType {
  kind: 'photo' | 'video';
  mime: string;
  extension: string;
}
const brand = (head: Buffer) =>
  head.subarray(4, 8).equals(Buffer.from('ftyp')) ? head.subarray(8, 12).toString('latin1') : '';
/** Brands of still pictures, which use the same container as MP4 videos. */
const PICTURE_BRANDS = new Set(['heic', 'heix', 'hevc', 'mif1', 'msf1', 'avif', 'avis']);
const isWebm = (head: Buffer) =>
  startsWith(head, [0x1a, 0x45, 0xdf, 0xa3]) && head.subarray(0, 64).includes('webm');

/** The type of a photo or video, only if its contents match its name. */
export function detectMediaType(name: string, head: Buffer): MediaType | undefined {
  const extension = path.extname(name).slice(1).toLowerCase();
  if (['jpg', 'jpeg', 'png', 'webp'].includes(extension)) {
    const type = detectFileType(name, head, head);
    return type && { kind: 'photo', mime: type.mime, extension };
  }
  const video = (mime: string): MediaType => ({ kind: 'video', mime, extension });
  const found = brand(head);
  const isMovie = found !== '' && !PICTURE_BRANDS.has(found);
  if (extension === 'mov' && isMovie) return video('video/quicktime');
  if ((extension === 'mp4' || extension === 'm4v') && isMovie) return video('video/mp4');
  if (extension === 'webm' && isWebm(head)) return video('video/webm');
  return undefined;
}

/** Bytes needed from each end of a file to recognise it. */
export const SAMPLE_BYTES = 65_536;

const startsWith = (data: Buffer, bytes: number[], offset = 0) =>
  data.subarray(offset, offset + bytes.length).equals(Buffer.from(bytes));
const isZip = (head: Buffer) => startsWith(head, [0x50, 0x4b, 0x03, 0x04]);
const isOldOffice = (head: Buffer) =>
  startsWith(head, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

function isText(head: Buffer): boolean {
  if (head.includes(0)) return false;
  try {
    // `stream` accepts a character that is cut off at the end of the sample.
    new TextDecoder('utf-8', { fatal: true }).decode(head, { stream: true });
    return true;
  } catch {
    return false;
  }
}

type Check = (head: Buffer, tail: Buffer) => boolean;
/** Office files are ZIP archives; the list of their contents is at the end. */
const zipWith =
  (entry: string): Check =>
  (head, tail) =>
    isZip(head) && (tail.includes(entry) || head.includes(entry));
const jpeg: Check = (head) => startsWith(head, [0xff, 0xd8, 0xff]);

const CHECKS: Record<string, Check> = {
  pdf: (head) => head.subarray(0, 1024).includes('%PDF-'),
  jpg: jpeg,
  jpeg,
  png: (head) => startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  webp: (head) =>
    head.subarray(0, 4).equals(Buffer.from('RIFF')) &&
    head.subarray(8, 12).equals(Buffer.from('WEBP')),
  heic: (head) =>
    head.subarray(4, 8).equals(Buffer.from('ftyp')) &&
    ['heic', 'heix', 'hevc', 'mif1', 'msf1'].includes(head.subarray(8, 12).toString('latin1')),
  txt: isText,
  csv: isText,
  docx: zipWith('word/'),
  xlsx: zipWith('xl/'),
  pptx: zipWith('ppt/'),
  odt: zipWith('opendocument.text'),
  ods: zipWith('opendocument.spreadsheet'),
  doc: isOldOffice,
  xls: isOldOffice,
};

/**
 * Returns the type if the extension is accepted and the contents match it. What the
 * browser claims about the file is never used.
 */
export function detectFileType(
  name: string,
  head: Buffer,
  tail: Buffer,
): (FileType & { extension: string }) | undefined {
  const extension = path.extname(name).slice(1).toLowerCase();
  const known = Object.hasOwn(FILE_TYPES, extension) ? FILE_TYPES[extension] : undefined;
  if (!known || !CHECKS[extension]?.(head, tail)) return undefined;
  return { ...known, extension };
}
