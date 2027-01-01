import assert from 'node:assert/strict';
import test from 'node:test';
import { stateDeclarationProblem } from '../src/pseudo-style.ts';

test('a long unclosed url( in a style value is judged quickly', () => {
  const started = performance.now();
  stateDeclarationProblem({ property: 'background', value: `url(${' '.repeat(8000)}x`, important: false });
  assert.ok(performance.now() - started < 1000, 'took too long');
  assert.match(stateDeclarationProblem({ property: 'background', value: 'url( "//elsewhere" )', important: false })!, /url\(…\)/);
});
