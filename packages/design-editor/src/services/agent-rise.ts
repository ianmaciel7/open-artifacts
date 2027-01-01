/**
 * What the agent writes arrives on the artboard block by block, each rising a little.
 * Web Animations only: nothing is added to the artboard's document, so exports and saves never see it.
 */

import { useDocument } from '../state/document.ts';
import { useView } from '../state/view.ts';
import { frameOf } from './frames.ts';
import { usePresence } from './presence.ts';

const MAX_BLOCKS = 12;

/** The first level of the document with more than one element: what reads as its blocks. */
function blocksOf(doc: Document): Element[] {
  const visible = (el: Element): Element[] => [...el.children].filter((child) => !/^(script|style|template|link|meta|helmet)$/i.test(child.tagName));
  let blocks = visible(doc.body);
  while (blocks.length === 1 && visible(blocks[0]!).length) blocks = visible(blocks[0]!);
  return blocks.slice(0, MAX_BLOCKS);
}

function rise(path: string, tries = 10): void {
  const doc = frameOf(path)?.contentDocument;
  if (!doc?.body || !useView.getState().frames[path]?.booted) {
    // A new artboard is still loading.
    if (tries > 0) setTimeout(() => rise(path, tries - 1), 200);
    return;
  }
  blocksOf(doc).forEach((block, i) => block.animate(
    [{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0' }],
    { duration: 320, delay: i * 110, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' },
  ));
}

/** Starts watching; returns a function that stops. */
export function startAgentRise(): () => void {
  const seen = new Map<string, string>();
  return usePresence.subscribe((state, previous) => {
    if (state.agentWrote === previous.agentWrote || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const path of state.agentWrote?.paths ?? []) {
      // Wait a moment for the new source to render; skip artboards whose source did not change since last time.
      setTimeout(() => {
        const source = useDocument.getState().boards[path]?.source;
        if (!source || seen.get(path) === source) return;
        seen.set(path, source);
        rise(path);
      }, 150);
    }
  });
}
