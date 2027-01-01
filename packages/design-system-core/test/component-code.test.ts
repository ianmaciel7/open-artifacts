import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApiCards, buildManifest, checkDesignSystem, normalizeSystemIndex, normalizeTokens, parseComponentCode, searchSystemFiles } from '../src/index.ts';

const index = { v: 3, layout: 'files', createdOnFiles: { v: 1, at: '2026-01-01T00:00:00Z' }, title: 'Acme', libraries: [] };
const link = { import: '@acme/ui', file: 'packages/ui/src/Button.tsx', props: { icon: 'iconStart' } };

function system(code: unknown = link): Map<string, string> {
  return new Map([
    ['design-system.json', JSON.stringify(index)],
    ['components/Button/README.md', 'A button.'],
    ['components/Button/code.json', typeof code === 'string' ? code : JSON.stringify(code)],
    ['components/Card/README.md', 'A card.'],
  ]);
}

const input = (files: Map<string, string>) => ({ index: normalizeSystemIndex(index), tokens: normalizeTokens({}).tokens, files });

test('a linked component says what to import; one without a link says so', () => {
  const cards = buildApiCards(input(system()));
  assert.match(cards['api/components/Button.md']!, /import \{ Button \} from '@acme\/ui';/);
  assert.match(cards['api/components/Button.md']!, /\| `icon` \| `iconStart` \|/);
  assert.match(cards['api/components/Card.md']!, /Not linked to code/);
});

test('a system with no links says nothing about code', () => {
  const files = system();
  files.delete('components/Button/code.json');
  assert.doesNotMatch(buildApiCards(input(files))['api/components/Card.md']!, /## Code/);
});

test('a default export is imported without braces', () => {
  const cards = buildApiCards(input(system({ import: '@/components/button', export: 'default' })));
  assert.match(cards['api/components/Button.md']!, /import Button from '@\/components\/button';/);
});

test('the manifest and search carry the link', () => {
  const manifest = buildManifest(normalizeSystemIndex(index), system());
  assert.deepEqual(manifest.components.find((component) => component.name === 'Button')!.code, link);
  assert.deepEqual(searchSystemFiles(system(), { query: 'button' }).results[0]!.code, link);
});

test('a value that could break out of the card is refused', () => {
  for (const bad of [{ import: "x'; alert(1) //" }, { file: 'a`b' }, { file: 'a\nb' }, { export: 'A B', import: 'x' }, { import: 'x', props: { a: 'b|c' } }, {}, 'nope']) {
    const files = system(bad);
    assert.ok(parseComponentCode(files.get('components/Button/code.json')!).problem, JSON.stringify(bad));
    assert.ok(checkDesignSystem(files).some((found) => found.file === 'components/Button/code.json' && found.level === 'error'));
    assert.doesNotMatch(buildApiCards(input(files))['api/components/Button.md']!, /## Code/);
  }
});

test('a link for no component is warned about', () => {
  const files = system();
  files.set('components/Ghost/code.json', JSON.stringify(link));
  assert.ok(checkDesignSystem(files).some((found) => found.file === 'components/Ghost/code.json' && found.level === 'warning'));
});
