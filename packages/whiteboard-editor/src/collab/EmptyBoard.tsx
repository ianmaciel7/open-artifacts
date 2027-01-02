/**
 * The empty board: the shared empty screen ("Nothing here yet" + "Ask the agent
 * or start editing.") until the person starts acting or the board fills; and,
 * while the agent fills an empty board, its cursor wandering there with the
 * working line (or, while it waits on the person, "Waiting for you in the chat").
 */

import { uiText } from '../i18n/locale.ts';
import { useEffect, useRef, useState } from 'react';
import { EmptyScreen } from '@openhandoff/editor-kit/react';
import { useAgent } from '../services/agent.ts';
import { maybeSession } from '../services/session.ts';
import { useBoard } from '../state/board.ts';
import { useTool } from '../state/tool.ts';
import { TURN_WORDS } from '../lib/agent-turn.ts';
import { useTurn } from '../services/agent-turn.ts';
import { WAITING_LATE, dismissesTip, waitingLineAt, workingLabel } from './empty-tips.ts';

/** True once the person clicked or pressed a key (other than focus moves and modifiers) while `enabled`. */
function useFirstInput(enabled: boolean): boolean {
  const [acted, setActed] = useState(false);
  useEffect(() => {
    if (!enabled || acted) return;
    const markActed = (): void => setActed(true);
    const onKeyDown = (event: KeyboardEvent): void => {
      if (dismissesTip(event.key)) markActed();
    };
    window.addEventListener('pointerdown', markActed, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', markActed, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [enabled, acted]);
  return acted;
}

/**
 * The working line on the empty board: it says the agent is working, then
 * how long it usually takes, then that it takes longer than usual. Its clock
 * stops while the agent waits on the person.
 */
function useWaitingLine(name: string, waits: boolean): string {
  const spent = useRef(0);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (waits) return;
    const from = Date.now() - spent.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = (): void => {
      const now = Date.now() - from;
      spent.current = now;
      setElapsed(now);
      const { forMs } = waitingLineAt(now, name);
      if (Number.isFinite(forMs)) timer = setTimeout(tick, Math.max(50, forMs));
    };
    tick();
    return () => {
      if (timer !== undefined) clearTimeout(timer);
      spent.current = Date.now() - from;
    };
  }, [waits, name]);
  return waitingLineAt(elapsed, name).text;
}

/** The agent's cursor wandering the empty board with its working line, or "Waiting for you in the chat". */
function EmptyBoardWaiting({ name, waits }: { name: string; waits: boolean }) {
  const line = useWaitingLine(name, waits);
  const text = waits ? TURN_WORDS.waiting : line;
  return (
    <div className="wb-empty-busy">
      <div aria-hidden="true" className="wb-empty-stage">
        <div className="wb-empty-agent" data-waits={waits ? '' : undefined}>
          <svg className="wb-cursor-arrow" width="18" height="18" viewBox="0 0 18 18">
            <path d="M2 1.5 L15.5 8.2 L9.3 9.6 L6.4 15.8 Z" fill="var(--wb-agent)" stroke="white" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
          <span className="wb-cursor-name">
            <span className={waits ? undefined : 'wb-shimmer'}>{text}</span>
          </span>
        </div>
      </div>
      <span className="sr-only" role="status">
        {waits ? TURN_WORDS.waiting : line === WAITING_LATE ? WAITING_LATE : workingLabel(name)}
      </span>
    </div>
  );
}

/** The empty board's unified empty screen, or the agent's working line (nothing once the board has content). */
export function EmptyBoard() {
  const empty = useBoard((state) => state.status === 'ready' && state.board.content.elements.length === 0);
  const filled = useBoard((state) => state.status === 'ready' && state.board.content.elements.length > 0);
  const claiming = useBoard((state) => (state.board.content.claimed?.length ?? 0) > 0);
  const tool = useTool((state) => state.tool);
  const phase = useTurn((state) => state.turn.phase);
  const name = useAgent((state) => state.name);
  const canEdit = maybeSession()?.canEdit ?? false;
  const acted = useFirstInput(canEdit);
  const [everFilled, setEverFilled] = useState(false);

  useEffect(() => {
    if (filled) setEverFilled(true);
  }, [filled]);

  if (!empty) return null;

  const working = phase === 'working' || phase === 'waits';
  if (working && canEdit) {
    return (
      <div className="wb-empty">
        <EmptyBoardWaiting name={name} waits={phase === 'waits'} />
      </div>
    );
  }

  if (everFilled || claiming || acted || tool !== 'select') return null;

  return (
    <div className="wb-empty" data-uncommentable="">
      <EmptyScreen
        title={uiText('Nothing here yet')}
        description={canEdit ? uiText('Ask the agent or start editing.') : undefined}
        className="pointer-events-none"
      />
    </div>
  );
}
