import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import vm from 'node:vm';
import { clientScriptFromSource } from '../src/frame/local.ts';

const MARKDOWN_SCRIPT = join(import.meta.dirname, '..', 'src', 'frame', 'client', 'markdown.ts');

class FakeNode {
  childNodes: FakeNode[] = [];
  parentElement: FakeElement | null = null;
}

class FakeText extends FakeNode {
  data: string;
  constructor(data: string) {
    super();
    this.data = data;
  }
  get textContent(): string {
    return this.data;
  }
}

class FakeElement extends FakeNode {
  localName: string;
  className = '';
  attrs = new Map<string, string>();
  constructor(tag: string, children: FakeNode[] = []) {
    super();
    this.localName = tag.toLowerCase();
    for (const child of children) {
      child.parentElement = this;
      this.childNodes.push(child);
    }
  }
  get children(): FakeElement[] {
    return this.childNodes.filter((n): n is FakeElement => n instanceof FakeElement);
  }
  get textContent(): string {
    return this.childNodes.map((n) => (n instanceof FakeText ? n.data : (n as FakeElement).textContent)).join('');
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  matches(selector: string): boolean {
    const tags = selector.split(',').map((s) => s.trim().toLowerCase());
    return tags.includes(this.localName);
  }
  closest(selector: string): FakeElement | null {
    for (let cur: FakeElement | null = this; cur; cur = cur.parentElement) {
      if (cur.matches(selector)) return cur;
    }
    return null;
  }
  querySelectorAll(selector: string): FakeElement[] {
    const out: FakeElement[] = [];
    const walk = (el: FakeElement): void => {
      for (const child of el.children) {
        if (child.matches(selector)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector: string): FakeElement | null {
    if (selector.startsWith(':scope > ')) {
      const tag = selector.slice(':scope > '.length);
      return this.children.find((c) => c.matches(tag)) ?? null;
    }
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

class FakeHTMLInputElement extends FakeElement {}
class FakeHTMLTextAreaElement extends FakeElement {}
class FakeHTMLSelectElement extends FakeElement {}
class FakeHTMLOListElement extends FakeElement {
  start = 1;
}

/** Minimal DOM harness to run the classic frame/client/markdown.ts script against a table. */
function runFrameMarkdown(makeBody: (classes: { Element: typeof FakeElement; Text: typeof FakeText }) => FakeElement): string {
  const body = makeBody({ Element: FakeElement, Text: FakeText });
  const state: { handler: ((command: Record<string, unknown>) => void) | null } = { handler: null };
  let captured = '';
  const windowObj: Record<string, unknown> = {
    __openHandoffMarkdown: (start: (env: { send: (msg: Record<string, unknown>) => void }) => (cmd: Record<string, unknown>) => void) => {
      state.handler = start({
        send: (msg) => {
          const fm = msg.__frame_markdown as { text?: string } | undefined;
          if (fm?.text !== undefined) captured = fm.text;
        },
      });
    },
  };
  const context = vm.createContext({
    window: windowObj,
    document: {
      body,
      createRange: () => ({ selectNodeContents() {}, getClientRects: () => [] }),
    },
    performance: { now: () => 0 },
    Node: FakeNode,
    Text: FakeText,
    Element: FakeElement,
    HTMLInputElement: FakeHTMLInputElement,
    HTMLTextAreaElement: FakeHTMLTextAreaElement,
    HTMLSelectElement: FakeHTMLSelectElement,
    HTMLOListElement: FakeHTMLOListElement,
    getComputedStyle: () => ({ display: 'inline' }),
  });
  vm.runInContext(clientScriptFromSource(MARKDOWN_SCRIPT), context, { filename: 'markdown.ts' });
  assert.ok(state.handler, 'markdown script should register __openHandoffMarkdown');
  state.handler({ request: 'r1', isSecret: () => false });
  return captured;
}

describe('frame client markdown table cell pipe escaping', () => {
  it('keeps table cells valid GFM when code contains backslash-pipe', () => {
    const md = runFrameMarkdown(({ Element, Text }) =>
      new Element('body', [
        new Element('table', [
          new Element('tr', [
            new Element('th', [new Element('code', [new Text('a\\|b')])]),
            new Element('th', [new Text('plain a\\|b and a|b')]),
          ]),
          new Element('tr', [
            new Element('td', [new Element('code', [new Text('a\\\\|b')])]),
            new Element('td', [new Element('code', [new Text('a|b')])]),
          ]),
        ]),
      ]),
    );
    const lines = md.trim().split('\n');
    assert.equal(lines.length, 3, `expected 3 table lines, got:\n${md}`);
    // Every pipe inside a cell (between outer `| ` and ` |`) must be preceded by an odd number of backslashes.
    for (const row of [lines[0]!, lines[2]!]) {
      const inner = row.slice(2, -2);
      const cells = inner.split(' | ');
      assert.equal(cells.length, 2, `expected 2 cells in ${row}`);
      for (const cell of cells) {
        assert.doesNotMatch(cell, /(?<!\\)(?:\\\\)*\|/, `unescaped pipe (even backslashes) in cell ${JSON.stringify(cell)} of ${row}`);
      }
    }
    assert.ok(lines[0]!.includes('plain a\\\\\\|b and a\\|b'), `plain text should preserve escaped backslash and pipe: ${lines[0]}`);
    assert.ok(lines[2]!.includes('`a\\|b`'), `code pipe should be escaped: ${lines[2]}`);
  });
});
