/**
 * The "Request variations" panel of one artboard. It sits beside the canvas
 * (at the bottom on a narrow screen) so the design stays in sight. The request
 * goes to the person's own agent.
 */

import { uiFormat, uiText } from '../i18n/locale.ts';
import { Button } from '@openhandoff/ui';
import { X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { VARIATION_ASPECTS, VARIATION_COUNTS, VARIATION_NOTE_LIMIT, VARIATION_PRESETS, VARIATION_RANGES, presetOf, variationsRequest, type VariationAspect, type VariationPreset, type VariationRange } from '../lib/variations.ts';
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

  const presets: Record<VariationPreset, string> = { layout: uiText('New layout'), colors: uiText('New colors'), style: uiText('New style') };
  const preset = presetOf(aspects);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [close]);

  const submit = (): void => {
    const request = variationsRequest({ board, count, range, aspects, note });
    close();
    void (hasAgent ? sendToAgent(request) : copyAgentRequest(request));
  };

  return (
    <section
      role="dialog"
      aria-label={uiFormat`Variations of ${title}`}
      data-variations=""
      className="fixed inset-x-2 bottom-2 z-50 flex max-h-[70dvh] flex-col gap-3 overflow-y-auto rounded-xl border border-line bg-chrome p-3 text-fg shadow-lg sm:inset-x-auto sm:top-14 sm:right-3 sm:bottom-auto sm:w-80"
    >
      <header className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-[13px] font-semibold">{uiFormat`Variations of ${title}`}</h2>
        <Button variant="secondary" aria-label={uiText('Close')} onClick={close}>
          <X className="size-3.5" />
        </Button>
      </header>
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(VARIATION_PRESETS) as VariationPreset[]).map((id) => (
          <Choice key={id} pressed={preset === id} onPress={() => setAspects(preset === id ? VARIATION_ASPECTS : VARIATION_PRESETS[id])}>
            {presets[id]}
          </Choice>
        ))}
      </div>
      <textarea
        autoFocus={window.matchMedia('(pointer: fine)').matches}
        className="min-h-16 shrink-0 rounded-md border border-line bg-transparent p-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={uiText('Anything else? (optional)')}
        placeholder={uiText('Anything else? (optional)')}
        maxLength={VARIATION_NOTE_LIMIT}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <details className="text-[13px]">
        <summary className="cursor-pointer text-fg-muted">
          {uiText('Options')}: {count} · {ranges[range]}
        </summary>
        <div className="mt-3 flex flex-col gap-4">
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
        </div>
      </details>
      <Button variant="primary" className="shrink-0" disabled={!aspects.length} onClick={submit}>
        {hasAgent ? uiText('Send to agent') : uiText('Copy request')}
      </Button>
    </section>
  );
}

export function VariationsDialog(): ReactNode {
  const board = useVariations((s) => s.board);
  return board === null ? null : <Form key={board} board={board} close={() => useVariations.setState({ board: null })} />;
}
