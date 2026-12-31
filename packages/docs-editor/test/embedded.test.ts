import assert from 'node:assert/strict';
import { test } from 'node:test';
import { surfaceAt } from '../src/app/embedded.ts';

test('a doc is a page of its own unless its address says another artifact shows it', () => {
  assert.equal(surfaceAt(false, '?open_handoff_card=read'), 'page');
  assert.equal(surfaceAt(true, ''), 'page', 'the Shell frames the page too');
  assert.equal(surfaceAt(true, '?open_handoff_card=maybe&open_handoff_embed=yes'), 'page');
});

test('a card is to read or to edit', () => {
  assert.equal(surfaceAt(true, '?open_handoff_card=read'), 'read');
  assert.equal(surfaceAt(true, '?open_handoff_embed=1&open_handoff_card=read'), 'read');
  assert.equal(surfaceAt(true, '?open_handoff_card=edit'), 'edit');
  assert.equal(surfaceAt(true, '?open_handoff_embed=1'), 'edit');
});
