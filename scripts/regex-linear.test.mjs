import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trimBase } from '../packages/model-gateway/src/providers/http.ts';
import { escapeHtmlComment } from '../packages/motion-export/src/standalone/html.ts';

// A run that ends in something else made the old patterns retry from every position: seconds for these lengths.
const quick = (name, run) => test(name, () => {
  const start = performance.now();
  run();
  assert.ok(performance.now() - start < 1000, `${name} took ${Math.round(performance.now() - start)} ms`);
});

quick('trimming trailing slashes is linear', () => {
  assert.equal(trimBase('a' + '/'.repeat(200_000) + 'b').length, 200_002);
});

quick('escaping an HTML comment is linear', () => {
  assert.equal(escapeHtmlComment('-'.repeat(200_000)).length, 200_000);
});
