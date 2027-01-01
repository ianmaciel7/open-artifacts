import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { marked } from 'marked';
import { type Block, blocksToMarkdown, type Inline, type Marks, parseMarkdown } from '../src/index.ts';

let serial = 0;
const id = () => `tp.${++serial}`;
const words = (text: string, marks?: Marks): Inline[] => Array.from(text, ch => ({ id: id(), ch, ...(marks ? { marks } : {}) }));
const oneCellTable = (text: string, marks?: Marks): Block[] => [
  {
    id: id(),
    type: 'table',
    children: [
      {
        id: id(),
        type: 'tableRow',
        children: [{ id: id(), type: 'cell', children: [{ id: id(), type: 'paragraph', inline: words(text, marks) }] }],
      },
    ],
  },
];

describe('blocksToMarkdown table pipe escaping', () => {
  it('keeps table cells valid GFM when text or code contains pipes and backslashes', () => {
    const cases: Array<[string, Marks | undefined, string]> = [
      ['a|b', undefined, 'a|b'],
      ['a\\|b', undefined, 'a\\|b'],
      ['a\\\\|b', undefined, 'a\\\\|b'],
      ['a|b', { code: true }, 'a|b'],
      ['a\\|b', { code: true }, 'a|b'],
      ['a\\\\|b', { code: true }, 'a\\\\|b'],
    ];
    for (const [input, marks, expectedInMarked] of cases) {
      const md = blocksToMarkdown(oneCellTable(input, marks));
      const html = String(marked(md));
      assert.match(html, /<table>/, `expected valid GFM table for ${JSON.stringify(input)} (code=${Boolean(marks?.code)}), got markdown ${JSON.stringify(md)} => ${html}`);
      assert.ok(html.includes(expectedInMarked), `expected ${JSON.stringify(expectedInMarked)} in ${html}`);
      if (!marks?.code) {
        let n = 0;
        const parsed = parseMarkdown(md, { take: () => `rt.${++n}` });
        const roundtripped = parsed[0]?.children?.[0]?.children?.[0]?.children?.[0]?.inline?.map(item => ('ch' in item ? item.ch : '')).join('');
        assert.equal(roundtripped, input, `round-trip failed for ${JSON.stringify(input)}`);
      }
    }
  });
});
