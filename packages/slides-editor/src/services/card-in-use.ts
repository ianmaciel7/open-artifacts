/** The live link card the person is working in (`@openhandoff/editor-kit/card-in-use` has the rules). */

import { create } from 'zustand';
import { watchCardInUse } from '@openhandoff/editor-kit/card-in-use';
import { useStageGesture } from '../components/stage/store.ts';

export const useCardInUse = create<{ frame: HTMLIFrameElement | null }>()(() => ({ frame: null }));

let watch: ReturnType<typeof watchCardInUse> | null = null;

/** Done: back to the slide. */
export const leaveCard = (): void => watch?.done();

export function startCardInUse(): () => void {
  const started = watchCardInUse({
    card: (node) => (node instanceof HTMLIFrameElement && node.dataset.openHandoffCard === 'edit' ? node : null),
    bar: '[data-card-bar]',
    paused: () => Boolean(useStageGesture.getState().move || useStageGesture.getState().draft),
    changed: (frame) => useCardInUse.setState({ frame }),
    leave: () => (document.activeElement as HTMLElement | null)?.blur(),
  });
  watch = started;
  return () => {
    started.stop();
    if (watch === started) watch = null;
  };
}
