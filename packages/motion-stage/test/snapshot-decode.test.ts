import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { whyNoDecode } from '../src/runtime/snapshot/draw.ts';

function withMockDomParser<T>(onParse: (input: string, mime: string) => unknown, run: () => T): T {
  const prev = globalThis.DOMParser;
  class FakeDOMParser {
    parseFromString(input: string, mime: string) {
      return onParse(input, mime);
    }
  }
  (globalThis as unknown as { DOMParser: unknown }).DOMParser = FakeDOMParser;
  try {
    return run();
  } finally {
    if (prev === undefined) delete (globalThis as unknown as { DOMParser?: unknown }).DOMParser;
    else (globalThis as unknown as { DOMParser: unknown }).DOMParser = prev;
  }
}

describe('whyNoDecode', () => {
  it('skips DOMParser when svg contains DOCTYPE or ENTITY declarations', () => {
    const called: string[] = [];
    const payloads = [
      '<!DOCTYPE svg [<!ENTITY a "xxxxxxxxxx"><!ENTITY b "&a;&a;">]><svg>&b;</svg>',
      '<!doctype svg><svg/>',
      '<!ENTITY x "1"><svg/>',
    ];
    withMockDomParser(
      (input) => {
        called.push(input);
        return { getElementsByTagName: () => [{ querySelector: () => null, firstChild: null, textContent: 'entity error' }] };
      },
      () => {
        for (const payload of payloads) {
          assert.equal(whyNoDecode(payload), '');
        }
      },
    );
    assert.deepEqual(called, []);
  });

  it('reports parsererror for malformed SVG without DTD', () => {
    let parses = 0;
    const msg = withMockDomParser(
      () => {
        parses += 1;
        return {
          getElementsByTagName: (name: string) =>
            name === 'parsererror' ? [{ querySelector: () => null, firstChild: null, textContent: 'mismatched tag Location: http://example/' }] : [],
        };
      },
      () => whyNoDecode('<svg><g></svg>'),
    );
    assert.equal(parses, 1);
    assert.match(msg, /mismatched tag/);
    assert.doesNotMatch(msg, /http:\/\/example\//);
  });
});
