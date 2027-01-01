import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTemplate } from '@openhandoff/dc';
import { changedElements } from '../src/lib/changed-elements.ts';

const diff = (before: string, after: string) => changedElements(parseTemplate(before), parseTemplate(after));
const page = '<div><h1>Title</h1><p>Text</p></div>';

test('a rewritten text marks that element', () => {
  assert.deepEqual(diff(page, '<div><h1>New title</h1><p>Text</p></div>'), [1]);
});

test('an added block is marked once, not its children too', () => {
  assert.deepEqual(diff(page, '<div><h1>Title</h1><p>Text</p><ul><li>One</li></ul></div>'), [3]);
});

test('no visible change, or too many, is not known', () => {
  assert.equal(diff(page, page), null);
  assert.equal(diff('<div></div>', `<div>${Array.from({ length: 9 }, (_, i) => `<p>${i}</p>`).join('')}</div>`), null);
});
