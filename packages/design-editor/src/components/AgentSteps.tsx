/** The agent's work as a short list: one line per artboard, spinning while it works, ticked once written. */

import { Check, Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useDocument } from '../state/document.ts';
import { usePresence } from '../services/presence.ts';
import { useAgent } from '../services/agent.ts';

const NONE: string[] = [];

export function AgentSteps(): ReactNode {
  const wrote = usePresence((s) => s.agentWrote?.paths ?? NONE);
  const working = useAgent((s) => (s.status.busy && !s.status.waitingForPerson ? s.workingOn : NONE));
  const boards = useDocument((s) => s.canvas.boards);
  const paths = [...new Set([...wrote, ...working])].filter((path) => boards[path]);
  if (!paths.length) return null;
  return (
    <ul data-agent-steps="" aria-live="polite" className="pointer-events-none absolute left-3 top-14 flex max-w-[45%] flex-col items-start gap-1">
      {paths.slice(-5).map((path) => {
        const done = wrote.includes(path);
        return (
          <li key={path} data-done={done || undefined} className="flex max-w-full items-center gap-1.5 rounded-full border border-chrome-line bg-[var(--color-chrome,white)] px-2.5 py-1 text-[12px] text-chrome-fg shadow-sm">
            {done
              ? <Check aria-hidden="true" className="size-3 shrink-0" />
              : <Loader2 aria-hidden="true" className="size-3 shrink-0 motion-safe:animate-spin" />}
            <span className="truncate">{boards[path]!.title || path.replace(/\.dc\.html$/, '')}</span>
          </li>
        );
      })}
    </ul>
  );
}
