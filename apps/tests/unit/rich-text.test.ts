import { describe, expect, it } from 'vitest';
import {
  applyFormat,
  continueList,
  countTasks,
  parseInline,
  parseText,
  plainText,
  setTask,
} from '../../frontend/src/js/components/rich-text/parse.js';

const words = (text: string) => [{ type: 'text', text }];

it('finds headings, lists, tasks, quotes and paragraphs', () => {
  const text =
    '# Trip\nPack early.\nReally.\n\n- Hat\n* Shoes\n1. Go\n- [ ] Book\n- [x] Pay\n> Bye';
  expect(parseText(text)).toEqual([
    { type: 'heading', level: 1, content: words('Trip') },
    {
      type: 'paragraph',
      items: [{ content: words('Pack early.') }, { content: words('Really.') }],
    },
    { type: 'bullet', items: [{ content: words('Hat') }, { content: words('Shoes') }] },
    { type: 'number', items: [{ content: words('Go') }] },
    {
      type: 'task',
      items: [
        { line: 7, done: false, content: words('Book') },
        { line: 8, done: true, content: words('Pay') },
      ],
    },
    { type: 'quote', items: [{ content: words('Bye') }] },
  ]);
  expect(parseText('#tag and -1')).toMatchObject([{ type: 'paragraph' }]);
  expect(parseText(null)).toEqual([]);
  expect(countTasks(text)).toEqual({ all: 2, done: 1 });
  expect(plainText('# **Big** _day_\n- [link](https://a.example)')).toBe('Big day\nlink');
});

describe('inside a line', () => {
  it('finds bold, italic and web addresses', () => {
    expect(parseInline('a **b _c_** d')).toEqual([
      { type: 'text', text: 'a ' },
      {
        type: 'bold',
        content: [
          { type: 'text', text: 'b ' },
          { type: 'italic', content: words('c') },
        ],
      },
      { type: 'text', text: ' d' },
    ]);
    expect(parseInline('See https://a.example/x_y_z.')).toEqual([
      { type: 'text', text: 'See ' },
      { type: 'link', text: 'https://a.example/x_y_z', href: 'https://a.example/x_y_z' },
      { type: 'text', text: '.' },
    ]);
  });
  it.each(['snake_case_name', '2 ** 3', '<script>alert(1)</script>', '[x](javascript:alert(1))'])(
    'leaves %s as text',
    (text) => {
      expect(parseInline(text)).toEqual(words(text));
    },
  );
  it('stays fast with a long text made to be slow', () => {
    const started = performance.now();
    for (const piece of ['**a', '_a ', '[a', '- [ ] _', 'https://']) {
      parseText(piece.repeat(20_000 / piece.length));
    }
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

it('ticks one task and nothing else', () => {
  expect(setTask('- [ ] a [ ]\n- [ ] b', 0, true)).toBe('- [x] a [ ]\n- [ ] b');
  expect(setTask('- [ ] a\n- [x] b', 1, false)).toBe('- [ ] a\n- [ ] b');
});

it('adds marks and takes them away again', () => {
  const bold = applyFormat('one two', 4, 7, 'bold');
  expect(bold).toEqual({ text: 'one **two**', start: 6, end: 9 });
  expect(applyFormat(bold.text, bold.start, bold.end, 'bold')).toEqual({
    text: 'one two',
    start: 4,
    end: 7,
  });
  const list = applyFormat('- a\nb\nc', 1, 5, 'numbers');
  expect(list.text).toBe('1. a\n2. b\nc');
  expect(applyFormat(list.text, list.start, list.end, 'numbers').text).toBe('a\nb\nc');
  expect(applyFormat('', 0, 0, 'tasks')).toEqual({ text: '- [ ] ', start: 6, end: 6 });
});

it('goes on with a list after Enter, and ends it in an empty item', () => {
  expect(continueList('- [x] a', 7)?.text).toBe('- [x] a\n- [ ] ');
  expect(continueList('9. a', 4)?.text).toBe('9. a\n10. ');
  expect(continueList('- a\n- ', 6)).toEqual({ text: '- a\n', start: 4, end: 4 });
  expect(continueList('text', 4)).toBeNull();
});
