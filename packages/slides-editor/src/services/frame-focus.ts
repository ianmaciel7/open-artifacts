/** What may have the focus of the frames on a slide (`@openhandoff/editor-kit` has the rules). */
import { create } from 'zustand';
import { guardFrameFocus, type FrameMayFocus } from '@openhandoff/editor-kit';
import { STILL_FRAME } from '../render/embed-still.ts';

/** The documents of the embeds that took the focus again after it was taken back: drawn as stills from then on. */
export const useFocusTakers = create<{ pages: ReadonlySet<string> }>()(() => ({ pages: new Set() }));

const EMBED = `[data-open-handoff-kind="embed"], [${STILL_FRAME}]`;

function mayFocus(frame: HTMLIFrameElement): FrameMayFocus {
  if (frame.matches(EMBED)) return 'never';
  return frame.matches('[data-open-handoff-card]') ? 'visited' : 'always';
}

export function startFrameFocus(): () => void {
  const tookBefore = new WeakSet<HTMLIFrameElement>();
  return guardFrameFocus({
    mayFocus,
    took(frame) {
      if (!frame.matches(EMBED) || frame.hasAttribute(STILL_FRAME)) return;
      if (tookBefore.has(frame)) useFocusTakers.setState(({ pages }) => ({ pages: new Set([...pages, frame.srcdoc]) }));
      else tookBefore.add(frame);
    },
  });
}
