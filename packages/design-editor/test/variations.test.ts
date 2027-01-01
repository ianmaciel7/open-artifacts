import assert from 'node:assert/strict';
import { test } from 'node:test';
import { variationsRequest } from '../src/lib/variations.ts';

test('the request says how many, how far, what may change and to keep the original', () => {
  const text = variationsRequest({ board: 'Home.dc.html', count: 3, range: 'explore', aspects: ['colors', 'layout'], note: ' warmer ' });
  assert.match(text, /^Make 3 variations of the artboard Home\.dc\.html\./);
  assert.match(text, /Change only: layout, colors\. Keep the same: text content, fonts, images\./);
  assert.match(text, /leave the original as it is\.\nwarmer$/);
});
