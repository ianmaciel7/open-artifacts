import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { sniffImageMime } from '../../motion-core/src/video-clips/photo.ts';
import { dependency } from '../../ui/src/svg-motion.ts';
import { classify } from '../src/capture.ts';

/** Each input is just long enough that a backtracking regex takes seconds, and a linear one no time at all. */
function quick(name: string, run: () => unknown): void {
  const started = performance.now();
  run();
  assert.ok(performance.now() - started < 1000, `${name} took too long`);
}

// The sheets module pulls in the editor's components, which this pool cannot load: take its pattern from the source.
const source = readFileSync(new URL('../../sheets-editor/src/format/custom-format-agent.ts', import.meta.url), 'utf8');
const datePattern = new RegExp(/return \/(.+)\/\.test\(pattern\)/.exec(source)![1]!);

const comments = Buffer.from('<!---->'.repeat(27));

test('patterns that took exponential time on outside input', () => {
  quick('classify', () => classify(comments, ''));
  quick('sniffImageMime', () => sniffImageMime(comments));
  quick('dependency', () => dependency(`${'\\a'.repeat(27)} `));
  quick('datePattern', () => datePattern.test(`${'d'.repeat(42)}!`));
});

test('they still match what they matched', () => {
  const svg = Buffer.from('<!-- a --> <!-- b --><svg >');
  assert.equal(classify(svg, ''), 'image');
  assert.equal(sniffImageMime(svg), 'image/svg+xml');
  assert.deepEqual(dependency('a\\.b.end'), { id: 'a.b', event: 'end' });
  assert.ok(datePattern.test('mm/dd/yyyy') && !datePattern.test('mmm x'));
});
