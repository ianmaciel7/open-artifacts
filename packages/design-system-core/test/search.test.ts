/**
 * The search an agent runs on a design system (issue #121, finding a component or a token without reading every
 * file): what it finds, in which order, and the rule that holds for every query.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { emptySystemIndex, SEARCH_KINDS, SEARCH_MAX_LIMIT, SearchArgsError, searchSystemFiles, type SearchHit } from '../src/index.ts';

const TOKENS = {
  meta: { source: 'github', repo: 'acme/ui', ref: 'main@1a2b3c4', components: { Button: 'src/Button.tsx' } },
  color: {
    themes: [{ id: 'light', name: 'Light' }, { id: 'dark', name: 'Dark' }],
    tokens: [
      { name: 'surface', value: { light: '#fbf7f1', dark: '#1d1a17' }, usage: 'Page background.' },
      { name: 'primary', value: '#0a5fff', usage: 'The main action.' },
      { name: 'button-primary', value: '{primary}' },
    ],
  },
  type: {
    families: { sans: 'system-ui, sans-serif' },
    groups: [{ name: 'Text', family: 'sans', styles: [{ name: 'body', fontSize: 15, usage: 'Running text.' }, { name: 'button-label', fontSize: 13 }] }],
  },
  spacing: { tokens: [{ name: 'space-2', value: '8px' }] },
  zIndex: { tokens: [{ name: 'z-modal', value: 100 }] },
};

function system(): Map<string, string> {
  return new Map([
    ['design-system.json', JSON.stringify(emptySystemIndex('Acme'))],
    ['tokens.json', JSON.stringify(TOKENS)],
    ['README.md', '# Acme\n\nA calm system.\n'],
    ['brand/voice.md', '# Voice\n\nWe say button, never CTA.\n'],
    ['components/Button/README.md', '# Button\n\nUse Button for the main action.\n'],
    ['components/Button/Button.d.ts', 'export interface ButtonProps {\n  /** How loud it is. */\n  variant?: \'solid\' | \'ghost\';\n  size?: \'sm\' | \'md\';\n}\n'],
    ['components/IconButton/README.md', '# IconButton\n\nA button that is only an icon.\n'],
    ['components/Card/README.md', '# Card\n\nCards group content.\n'],
    ['assets/Logos/mark.svg', '<svg/>'],
  ]);
}

const names = (hits: SearchHit[]): string[] => hits.map((hit) => `${hit.kind}:${hit.name}`);

describe('searchSystemFiles', () => {
  it('lists the exact name first, then names that hold the query, then what only mentions it', () => {
    const found = searchSystemFiles(system(), { query: 'Button' });
    assert.equal(found.query, 'button');
    assert.deepEqual(names(found.results), ['component:Button', 'token:button-primary', 'style:button-label', 'component:IconButton', 'section:Voice']);
    assert.equal(found.total, 5);
  });

  it('says what to read and how a token is written in CSS', () => {
    const [button] = searchSystemFiles(system(), { query: 'button', kinds: ['component'], limit: 1 }).results;
    assert.deepEqual(button, {
      kind: 'component',
      name: 'Button',
      group: 'Components',
      summary: 'Use Button for the main action.',
      read: 'api/components/Button.md',
    });
    const [surface] = searchSystemFiles(system(), { query: 'surface' }).results;
    assert.deepEqual(surface, { kind: 'token', name: 'surface', group: 'color', value: { light: '#fbf7f1', dark: '#1d1a17' }, usage: 'Page background.', css: '--surface', read: 'api/tokens.md' });
    const [primary] = searchSystemFiles(system(), { query: 'primary' }).results;
    assert.equal(primary!.value, '#0a5fff', 'one value when every theme has the same');
    assert.equal(searchSystemFiles(system(), { query: 'z-modal' }).results[0]!.group, 'zIndex');
  });

  it('finds a component by a prop or a variant its type declares, and says through which', () => {
    const ghost = searchSystemFiles(system(), { query: 'ghost' }).results;
    assert.deepEqual(names(ghost), ['component:Button']);
    assert.match(ghost[0]!.through!, /^variant: /);
    assert.equal(searchSystemFiles(system(), { query: 'size' }).results[0]!.through, 'size');
    // A word of the name beside a word only the type holds still finds it (it found nothing before the fix).
    for (const query of ['button ghost', 'variant ghost', 'ghost size']) {
      assert.deepEqual(names(searchSystemFiles(system(), { query }).results), ['component:Button'], query);
    }
    assert.equal(searchSystemFiles(system(), { query: 'button ghost nowhere' }).total, 0);
  });

  it('needs every word, in the name or in what describes the thing', () => {
    assert.deepEqual(names(searchSystemFiles(system(), { query: 'main  action' }).results), ['token:primary', 'component:Button']);
    assert.deepEqual(names(searchSystemFiles(system(), { query: 'color surface' }).results), ['token:surface']);
    assert.equal(searchSystemFiles(system(), { query: 'button nowhere' }).total, 0);
  });

  it('ranks a name that holds the words as written before one that holds them in another order, as the page does', () => {
    const files = system();
    files.set('brand/a.md', '# Button Primary\n\nText.\n');
    files.set('brand/b.md', '# Primary  Button Large\n\nText.\n');
    files.set('brand/c.md', '# Primary Button\n\nText.\n');
    const found = searchSystemFiles(files, { query: 'primary button', kinds: ['section', 'token'] });
    assert.deepEqual(names(found.results), ['section:Primary Button', 'section:Primary  Button Large', 'token:button-primary', 'section:Button Primary']);
  });

  it('finds a component by the group the page lists it under, also when it names none', () => {
    const files = system();
    files.set('components/Landing/preview.html', '<!-- @dsCard page group="Marketing" -->\n<div></div>\n');
    files.set('components/Home/preview.html', '<!-- @dsCard page -->\n<div></div>\n');
    const group = (query: string): string[] => searchSystemFiles(files, { query, kinds: ['component'] }).results.map((hit) => `${hit.group}:${hit.name}`);
    assert.deepEqual(group('components'), ['Components:Button', 'Components:Card', 'Components:IconButton']);
    assert.deepEqual(group('pages'), ['Pages:Home']);
    assert.deepEqual(group('marketing'), ['Marketing:Landing']);
  });

  it('keeps to the kinds asked for, and counts past the limit', () => {
    assert.deepEqual(names(searchSystemFiles(system(), { query: 'button', kinds: ['token', 'style'] }).results), ['token:button-primary', 'style:button-label']);
    assert.deepEqual(names(searchSystemFiles(system(), { query: 'mark', kinds: 'asset' }).results), ['asset:mark.svg']);
    const two = searchSystemFiles(system(), { query: 'button', limit: 2 });
    assert.equal(two.results.length, 2);
    assert.equal(two.total, 5);
  });

  it('refuses a query, kinds or a limit it cannot use, in words', () => {
    for (const args of [{}, { query: '' }, { query: '   ' }, { query: 7 }, { query: 'x'.repeat(101) }, { query: 'a', kinds: [] }, { query: 'a', kinds: ['colour'] }, { query: 'a', limit: 0 }, { query: 'a', limit: 1.5 }, { query: 'a', limit: SEARCH_MAX_LIMIT + 1 }, { query: 'a', limit: '3' }]) {
      assert.throws(() => searchSystemFiles(system(), args), SearchArgsError, JSON.stringify(args));
    }
  });

  it('finds nothing in a folder that is not a design system kept in files', () => {
    for (const index of [undefined, '{', 'null', '{"title":"Old"}']) {
      const files = system();
      if (index === undefined) files.delete('design-system.json');
      else files.set('design-system.json', index);
      assert.deepEqual(searchSystemFiles(files, { query: 'button' }), { query: 'button', total: 0, results: [] });
    }
    const broken = system();
    broken.set('tokens.json', '{');
    assert.deepEqual(names(searchSystemFiles(broken, { query: 'button', kinds: ['token', 'component'] }).results), ['component:Button', 'component:IconButton']);
  });

  it('holds for any query: ranked in order, within the limit, of the kinds asked, every word found', () => {
    const seed = Number(process.env.DS_SEARCH_SEED) || Date.now() % 2147483647;
    let state = seed;
    const next = (): number => (state = (state * 48271) % 2147483647) / 2147483647;
    const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
    const pieces = ['button', 'Butt', 'primary', 'space', 'a', 'e', 'ghost', 'voice', 'card', 'z', '#', '8px', 'icon', 'MAIN', 'logos', '--', '.', '{'];
    const all = searchSystemFiles(system(), { query: 'a', limit: SEARCH_MAX_LIMIT });
    assert.ok(all.total > 5, 'the sample system has things to find');
    for (let round = 0; round < 600; round++) {
      const query = Array.from({ length: 1 + Math.floor(next() * 3) }, () => pick(pieces)).join(pick([' ', '  ', '\t']));
      const kinds = next() < 0.5 ? undefined : SEARCH_KINDS.filter(() => next() < 0.5);
      const limit = 1 + Math.floor(next() * 12);
      const where = `seed ${seed}, round ${round}, query ${JSON.stringify(query)}, kinds ${JSON.stringify(kinds)}, limit ${limit}`;
      if (kinds && !kinds.length) {
        assert.throws(() => searchSystemFiles(system(), { query, kinds, limit }), SearchArgsError, where);
        continue;
      }
      const found = searchSystemFiles(system(), { query, ...(kinds ? { kinds } : {}), limit });
      const terms = query.trim().toLowerCase().split(/\s+/);
      assert.ok(found.results.length <= limit && found.results.length <= found.total, where);
      assert.equal(found.results.length, Math.min(limit, found.total), where);
      const rank = (hit: SearchHit): number => {
        const name = hit.name.toLowerCase();
        const spaced = name.trim().split(/\s+/).join(' ');
        return spaced === terms.join(' ') ? 0 : spaced.includes(terms.join(' ')) ? 1 : terms.every((term) => name.includes(term)) ? 2 : 3;
      };
      found.results.forEach((hit, at) => {
        assert.ok(!kinds || kinds.includes(hit.kind), where);
        assert.ok(hit.read && !hit.read.startsWith('/') && !hit.read.includes('..'), where);
        if (at) assert.ok(rank(found.results[at - 1]!) <= rank(hit), where);
        if (hit.kind === 'token') assert.equal(hit.css, `--${hit.name}`, where);
      });
      // The same search without a limit lists the same things first.
      const wide = searchSystemFiles(system(), { query, ...(kinds ? { kinds } : {}), limit: SEARCH_MAX_LIMIT });
      assert.deepEqual(wide.results.slice(0, limit), found.results, where);
      assert.equal(wide.total, found.total, where);
    }
  });
});
