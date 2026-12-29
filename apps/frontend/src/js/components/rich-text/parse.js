/**
 * Notes are stored as plain text with a few marks. This file turns them into blocks without
 * touching the page, so it can be tested alone:
 *   # Heading, ## Smaller heading, - item, 1. item, - [ ] task, - [x] done, > quote,
 *   **bold**, _italic_, [text](https://…) and plain web addresses.
 */

const LINES = [
  ['heading', /^(#{1,2})\s+(\S.*)$/],
  ['task', /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/],
  ['bullet', /^\s*[-*]\s+(\S.*)$/],
  ['number', /^\s*\d{1,3}[.)]\s+(\S.*)$/],
  ['quote', /^>\s?(.*)$/],
];
/** Only web addresses: anything else, such as `javascript:`, stays plain text. */
const INLINE =
  /\*\*(?=\S)(.+?)\*\*|(?<![\w])_(?=\S)(.+?)_(?!\w)|\[([^[\]]+)\]\((https?:\/\/[^\s()]+)\)|(https?:\/\/[^\s<>"]+)/g;

/** @returns {{ type: 'text' | 'bold' | 'italic' | 'link', text?: string, href?: string, content?: object[] }[]} */
export function parseInline(text) {
  const parts = [];
  const add = (value) => value && parts.push({ type: 'text', text: value });
  let position = 0;
  for (const match of text.matchAll(INLINE)) {
    const [whole, bold, italic, label, target, address] = match;
    add(text.slice(position, match.index));
    position = match.index + whole.length;
    if (bold) parts.push({ type: 'bold', content: parseInline(bold) });
    else if (italic) parts.push({ type: 'italic', content: parseInline(italic) });
    else if (label) parts.push({ type: 'link', text: label, href: target });
    else {
      // The full stop after an address belongs to the sentence.
      const href = address.replace(/[.,;:!?)]+$/, '');
      parts.push({ type: 'link', text: href, href });
      add(address.slice(href.length));
    }
  }
  add(text.slice(position));
  return parts;
}

/** Blocks in order. `line` of a task is where it is in the text. */
export function parseText(text) {
  const blocks = [];
  let open = null;
  const into = (type) => {
    if (open?.type !== type) blocks.push((open = { type, items: [] }));
    return open.items;
  };
  (text ?? '').split(/\r?\n/).forEach((raw, line) => {
    if (!raw.trim()) {
      open = null;
      return;
    }
    const [type, match] = LINES.map(([name, pattern]) => [name, pattern.exec(raw)]).find(
      ([, found]) => found,
    ) ?? ['paragraph', [raw, raw]];
    if (type === 'heading') {
      open = null;
      blocks.push({ type, level: match[1].length, content: parseInline(match[2]) });
    } else if (type === 'task') {
      into(type).push({ line, done: match[1] !== ' ', content: parseInline(match[2]) });
    } else {
      into(type).push({ content: parseInline(match[1]) });
    }
  });
  return blocks;
}

const plain = (content) => content.map((part) => part.text ?? plain(part.content)).join('');
/** Without marks, for a short preview or a search. */
export const plainText = (text) =>
  parseText(text)
    .flatMap((block) => (block.items ?? [block]).map(({ content }) => plain(content)))
    .join('\n');

/** How many tasks there are and how many are done. */
export function countTasks(text) {
  const tasks = parseText(text).flatMap(({ type, items }) => (type === 'task' ? items : []));
  return { all: tasks.length, done: tasks.filter(({ done }) => done).length };
}

/** The text with one task ticked or not ticked. */
export const setTask = (text, line, done) =>
  text
    .split('\n')
    .map((content, index) =>
      index === line ? content.replace(/\[[ xX]\]/, done ? '[x]' : '[ ]') : content,
    )
    .join('\n');

const AROUND = { bold: '**', italic: '_' };
const BEFORE = { heading: '# ', list: '- ', numbers: '1. ', tasks: '- [ ] ' };
const ANY_START = /^(#{1,2}\s+|\s*[-*]\s+\[[ xX]\]\s+|\s*[-*]\s+|\s*\d{1,3}[.)]\s+|>\s?)/;

/** What a button of the toolbar does. Pressing it again takes the marks away. */
export function applyFormat(text, start, end, action) {
  const mark = AROUND[action];
  if (mark) {
    const chosen = text.slice(start, end);
    const outside =
      text.slice(start - mark.length, start) === mark &&
      text.slice(end, end + mark.length) === mark;
    if (outside) {
      return {
        text: text.slice(0, start - mark.length) + chosen + text.slice(end + mark.length),
        start: start - mark.length,
        end: end - mark.length,
      };
    }
    return {
      text: text.slice(0, start) + mark + chosen + mark + text.slice(end),
      start: start + mark.length,
      end: end + mark.length,
    };
  }
  // Whole lines, also when only a part of them is selected.
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const next = text.indexOf('\n', end);
  const to = next === -1 ? text.length : next;
  const lines = text.slice(from, to).split('\n');
  const startOf = (index) => (action === 'numbers' ? `${index + 1}. ` : BEFORE[action]);
  const remove = lines.every((line, index) => line.startsWith(startOf(index)));
  const changed = lines
    .map((line, index) => (remove ? '' : startOf(index)) + line.replace(ANY_START, ''))
    .join('\n');
  return {
    text: text.slice(0, from) + changed + text.slice(to),
    // With one line the cursor goes to its end, to go on writing.
    start: lines.length === 1 ? from + changed.length : from,
    end: from + changed.length,
  };
}

/** After Enter in a list: the next item, or the end of the list in an empty one. Else null. */
export function continueList(text, position) {
  const from = text.lastIndexOf('\n', position - 1) + 1;
  const line = text.slice(from, position);
  const match = /^(\s*)(?:([-*]) (\[[ xX]\] )?|(\d{1,3})([.)]) )(.*)$/.exec(line);
  if (!match) return null;
  const [, indent, bullet, task, number, after, content] = match;
  if (!content.trim()) {
    return { text: text.slice(0, from) + text.slice(position), start: from, end: from };
  }
  const item = bullet ? `${bullet} ${task ? '[ ] ' : ''}` : `${Number(number) + 1}${after} `;
  const added = `\n${indent}${item}`;
  const cursor = position + added.length;
  return {
    text: text.slice(0, position) + added + text.slice(position),
    start: cursor,
    end: cursor,
  };
}
