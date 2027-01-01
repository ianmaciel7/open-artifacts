/**
 * What the agent writes shows on the elements it changed: they rise into place one by one and stay outlined
 * while the artboard says it was edited. When the elements are not known, the artboard's blocks rise instead.
 * Web Animations only: nothing is added to the artboard's document, so exports and saves never see it.
 */

import { create } from 'zustand';
import { changedElements } from '../lib/changed-elements.ts';
import { useDocument } from '../state/document.ts';
import { useView } from '../state/view.ts';
import { templateOf } from './agent.ts';
import { frameOf } from './frames.ts';
import { usePresence } from './presence.ts';

const MAX_BLOCKS = 12;

/** The elements of each artboard the agent's last write changed (by tid). */
export const useTouched = create<{ boards: Record<string, number[]> }>()(() => ({ boards: {} }));

/** The first level of the document with more than one element: what reads as its blocks. */
function blocksOf(doc: Document): Element[] {
  const visible = (el: Element): Element[] => [...el.children].filter((child) => !/^(script|style|template|link|meta|helmet)$/i.test(child.tagName));
  let blocks = visible(doc.body);
  while (blocks.length === 1 && visible(blocks[0]!).length) blocks = visible(blocks[0]!);
  return blocks;
}

/** Resolves once the blocks are in place, so what is measured then is where they stay. */
function rise(path: string, tids: readonly number[] | null, done: () => void, tries = 10): void {
  const doc = frameOf(path)?.contentDocument;
  if (!doc?.body || !useView.getState().frames[path]?.booted) {
    // A new artboard is still loading.
    if (tries > 0) setTimeout(() => rise(path, tids, done, tries - 1), 200);
    return;
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
  const blocks = tids ? tids.flatMap((tid) => [...doc.querySelectorAll(`[data-dc-tpl="${tid}"]`)]) : blocksOf(doc);
  const rising = blocks.slice(0, MAX_BLOCKS).map((block, i) => block.animate(
    [{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0' }],
    { duration: 320, delay: i * 110, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' },
  ).finished);
  // A block replaced mid-way rejects; the measure happens either way.
  void Promise.allSettled(rising).then(done);
}

/** Starts watching; returns a function that stops. */
export function startAgentRise(): () => void {
  const before = new Map<string, string>();
  const seen = new Map<string, string>();
  const stopDocument = useDocument.subscribe((state, previous) => {
    if (state.boards === previous.boards) return;
    for (const [path, board] of Object.entries(previous.boards)) {
      if (board.source != null && state.boards[path]?.source !== board.source) before.set(path, board.source);
    }
  });
  const stopPresence = usePresence.subscribe((state, previous) => {
    if (state.agentWrote === previous.agentWrote) return;
    if (!state.agentWrote) return useTouched.setState({ boards: {} });
    for (const path of state.agentWrote.paths) {
      // Wait a moment for the new source to render; skip artboards whose source did not change since last time.
      setTimeout(() => {
        const source = useDocument.getState().boards[path]?.source;
        if (!source || seen.get(path) === source) return;
        seen.set(path, source);
        const old = before.get(path);
        const tids = old == null ? null : changedElements(templateOf(old), templateOf(source));
        useTouched.setState((s) => ({ boards: { ...s.boards, [path]: [] } }));
        rise(path, tids, () => {
          // The outlines go up once the elements stand still, unless a newer write took over.
          if (seen.get(path) === source && usePresence.getState().agentWrote) useTouched.setState((s) => ({ boards: { ...s.boards, [path]: tids ?? [] } }));
        });
      }, 150);
    }
  });
  return () => { stopDocument(); stopPresence(); };
}
