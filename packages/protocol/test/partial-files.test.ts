import assert from 'node:assert/strict';
import { test } from 'node:test';

import { applyFileEdits, fileEditsOf, lineRangeOf, sliceLines } from '../src/partial-files.ts';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const text = (made: ReturnType<typeof applyFileEdits>): string => ('bytes' in made ? new TextDecoder('utf-8', { ignoreBOM: true }).decode(made.bytes) : made.problem);

test('edits apply in order and keep the rest of the file, a BOM included', () => {
  assert.equal(text(applyFileEdits(bytes('\uFEFFred blue\r\n'), [{ old: 'red', new: 'green' }, { old: 'green blue', new: '$& ok' }])), '\uFEFF$& ok\r\n');
});

test('a passage that is missing, repeated or overlapping is refused, and so is a binary file', () => {
  assert.match(text(applyFileEdits(bytes('a b'), [{ old: 'c', new: '' }])), /edits\[0\]: old is not in the file/);
  assert.match(text(applyFileEdits(bytes('a a'), [{ old: 'a', new: '' }])), /more than once/);
  assert.match(text(applyFileEdits(bytes('aaa'), [{ old: 'aa', new: '' }])), /more than once/);
  assert.match(text(applyFileEdits(new Uint8Array([0xff, 0x00]), [{ old: 'a', new: '' }])), /not a UTF-8 text file/);
});

test('edits are a non-empty list of {old, new}, given alone', () => {
  for (const value of [{ edits: [] }, { edits: [{ old: '', new: 'x' }] }, { edits: [{ old: 'x' }] }, { edits: [{ old: 'x', new: 'y' }], content: 'z' }]) {
    assert.ok('problem' in fileEditsOf(value), JSON.stringify(value));
  }
});

test('a line range returns those lines, says where to go on, and keeps within the budget', () => {
  assert.equal(lineRangeOf(undefined), undefined);
  assert.deepEqual(lineRangeOf('2-4'), { from: 2, count: 3 });
  assert.deepEqual(lineRangeOf('7'), { from: 7, count: 1 });
  for (const bad of ['0', '4-2', 'a', 3]) assert.ok('problem' in lineRangeOf(bad)!, String(bad));
  assert.deepEqual(sliceLines('a\nb\nc', { from: 2, count: 1 }, 100), { content: 'b\n', from_line: 2, lines: 1, total_lines: 3, next_line: 3 });
  assert.deepEqual(sliceLines('a\nb\n', { from: 2, count: 9 }, 100), { content: 'b\n', from_line: 2, lines: 1, total_lines: 2 });
  assert.deepEqual(sliceLines('aa\nbb\ncc\n', { from: 1, count: 3 }, 6), { content: 'aa\nbb\n', from_line: 1, lines: 2, total_lines: 3, next_line: 3 });
  assert.match(sliceLines('abcdef\n', { from: 1, count: 1 }, 3).content, /^abc\n\.\.\.\(line cut/);
});
