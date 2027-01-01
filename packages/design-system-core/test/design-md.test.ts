import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DesignMdError, readDesignMd, writeDesignMd } from '../src/design-md.ts';
import { normalizeTokens } from '../src/tokens.ts';

const SOURCE = `---
version: alpha
name: Heritage
colors:
  primary: "#1a1c1e"
  accent: "{colors.primary}"
  odd: rebeccapurple
typography:
  h1:
    fontFamily: Public Sans
    fontSize: 3rem
    fontWeight: 600
    fontFeature: '"ss01"'
rounded:
  sm: 4px
spacing:
  sm: 8px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
---

## Overview

Calm and editorial.
`;

const filesOf = (text: string): Map<string, string> => {
  const read = readDesignMd(text);
  return new Map([
    ['tokens.json', JSON.stringify(read.tokens)],
    ['design-md.json', JSON.stringify(read.kept)],
    ['README.md', read.readme],
  ]);
};

test('a DESIGN.md becomes tokens the design system reads without dropping any', () => {
  const read = readDesignMd(SOURCE);
  assert.deepEqual(normalizeTokens(read.tokens).notes, []);
  assert.equal(read.readme, '## Overview\n\nCalm and editorial.\n');
  assert.deepEqual(read.tokens.radius?.tokens, [{ name: 'radius-sm', value: '4px' }]);
  assert.deepEqual(read.tokens.spacing?.tokens, [{ name: 'space-sm', value: '8px' }]);
  assert.equal(read.notes.length, 2, 'the named colour and fontFeature are reported');
});

test('the round trip keeps tokens, prose and what tokens.json cannot hold', () => {
  const first = writeDesignMd(filesOf(SOURCE), 'x').text;
  const a = readDesignMd(SOURCE);
  const b = readDesignMd(first);
  assert.deepEqual([b.tokens, b.kept, b.readme], [a.tokens, a.kept, a.readme]);
  assert.match(first, /rebeccapurple/);
  assert.match(first, /button-primary/);
});

test('light and dark groups become themes and come back', () => {
  const text = '---\nname: T\ncolors:\n  light:\n    bg: "#ffffff"\n  dark:\n    bg: "#000000"\n---\n';
  const read = readDesignMd(text);
  assert.deepEqual(read.tokens.color?.tokens, [{ name: 'bg', value: { light: '#ffffff', dark: '#000000' } }]);
  assert.deepEqual(readDesignMd(writeDesignMd(filesOf(text), 'x').text).tokens, read.tokens);
});

test('a file with no front matter is refused', () => {
  assert.throws(() => readDesignMd('# Just prose\n'), DesignMdError);
});
