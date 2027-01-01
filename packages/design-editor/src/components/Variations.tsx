/** The "Request variations" form of one artboard. The request goes to the person's own agent. */

import { uiFormat, uiText } from '../i18n/locale.ts';
import { Button, Dialog } from '@openhandoff/ui';
import { useState, type ReactNode } from 'react';
import { VARIATION_ASPECTS, VARIATION_COUNTS, VARIATION_NOTE_LIMIT, VARIATION_RANGES, variationsRequest, type VariationAspect, type VariationRange } from '../lib/variations.ts';
import { copyAgentRequest, sendToAgent } from '../services/agent.ts';
import { session } from '../services/session.ts';
import { useDocument } from '../state/document.ts';
import { useVariations } from '../state/variations.ts';

function Choice({ pressed, onPress, children }: { pressed: boolean; onPress: () => void; children: ReactNode }): ReactNode {
  return (
    <Button variant={pressed ? 'primary' : 'secondary'} aria-pressed={pressed} onClick={onPress}>
      {children}
    </Button>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }): ReactNode {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-[13px]">{label}</legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </fieldset>
  );
}

function Form({ board, close }: { board: string; close: () => void }): ReactNode {
  const title = useDocument((s) => s.canvas.boards[board]?.title) ?? board;
  const [count, setCount] = useState(3);
  const [range, setRange] = useState<VariationRange>('explore');
  const [aspects, setAspects] = useState<readonly VariationAspect[]>(VARIATION_ASPECTS);
  const [note, setNote] = useState('');
  const hasAgent = Boolean(session().agent);
  const ranges: Record<VariationRange, string> = { refine: uiText('Refine'), explore: uiText('Explore'), reimagine: uiText('Reimagine') };
  const parts: Record<VariationAspect, string> = { layout: uiText('Layout'), colors: uiText('Colors'), text: uiText('Text'), fonts: uiText('Fonts'), images: uiText('Images') };

  const submit = (): void => {
    const request = variationsRequest({ board, count, range, aspects, note });
    close();
    void (hasAgent ? sendToAgent(request) : copyAgentRequest(request));
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title={uiFormat`Variations of ${title}`}
      className="w-[min(24rem,calc(100vw-2rem))]"
      footer={
        <Button variant="primary" disabled={!aspects.length} onClick={submit}>
          {hasAgent ? uiText('Send to agent') : uiText('Copy request')}
        </Button>
      }
    >
      <div data-variations="" className="flex flex-col gap-4">
        <Group label={uiText('How many')}>
          {VARIATION_COUNTS.map((n) => (
            <Choice key={n} pressed={count === n} onPress={() => setCount(n)}>
              {n}
            </Choice>
          ))}
        </Group>
        <Group label={uiText('How much to change')}>
          {VARIATION_RANGES.map((id) => (
            <Choice key={id} pressed={range === id} onPress={() => setRange(id)}>
              {ranges[id]}
            </Choice>
          ))}
        </Group>
        <Group label={uiText('What can change')}>
          {VARIATION_ASPECTS.map((id) => (
            <Choice key={id} pressed={aspects.includes(id)} onPress={() => setAspects(aspects.includes(id) ? aspects.filter((other) => other !== id) : [...aspects, id])}>
              {parts[id]}
            </Choice>
          ))}
        </Group>
        <textarea
          className="min-h-16 rounded-md border border-line bg-transparent p-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={uiText('Anything else? (optional)')}
          placeholder={uiText('Anything else? (optional)')}
          maxLength={VARIATION_NOTE_LIMIT}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
    </Dialog>
  );
}

export function VariationsDialog(): ReactNode {
  const board = useVariations((s) => s.board);
  return board === null ? null : <Form board={board} close={() => useVariations.setState({ board: null })} />;
}
