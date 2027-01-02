/**
 * The start of an empty deck someone can edit: the shared empty screen with a
 * card per first slide (or, when the deck has design systems, per system and
 * Plain) and PowerPoint/PDF import as a link below.
 */

import { uiText } from '../i18n/locale.ts';
import { useCallback, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { LAYOUT_NAMES, type LayoutId } from '@openhandoff/slides-core';
import { EmptyScreen, type EmptyScreenCard } from '@openhandoff/editor-kit/react';
import { cn } from '@openhandoff/ui';
import { addSlide } from '../services/commands.ts';
import { useDesignSystems, type InstalledSystem } from '../services/design-systems.ts';
import { lookId } from '../services/theme/look-plan.ts';
import { applyLook } from '../services/theme/theme.ts';
import { startDeckHeading, startDeckLine } from '../lib/empty-deck.ts';
import { START_LAYOUTS } from '../lib/start-layouts.ts';
import { useStarted } from '../state/started.ts';
import { StartCardSlide } from './StartCardSlide.tsx';
import { ImportPanel } from '../import/ImportPanel.tsx';

interface StartCard {
  key: string;
  name: string;
  layout: LayoutId;
  swatches?: string[];
  onPick(): void;
}

/** Adds the first slide and remembers it for "Change layout". */
function start(layout: LayoutId): boolean {
  const slideId = addSlide(layout);
  if (!slideId) return false;
  useStarted.setState({
    started: { slideId, layout },
    changedElsewhere: false,
  });
  return true;
}

/** A system's title without a closing "design system" (any case, after a space). */
function withoutSuffix(title: string, suffix: string): string {
  const head = title.slice(0, title.length - suffix.length);
  return title.toLowerCase().endsWith(suffix) && head !== head.trimEnd() ? head.trimEnd() : title;
}

function systemCard(system: InstalledSystem): StartCard {
  const theme = system.look.themes[0];
  return {
    key: `system:${system.namespace}`,
    name: withoutSuffix(system.title, 'design system'),
    layout: 'title',
    swatches: theme ? theme.colors.map((color) => color.value).slice(0, 5) : [],
    onPick: () => {
      if (!start('title')) return;
      if (theme) applyLook(lookId(system.namespace, theme.id));
    },
  };
}

/** The empty deck's start: pick a first slide. `agent`: the agent's name when one can be asked. */
export function StartDeck({ agent }: { agent: string | null }): ReactNode {
  const systems = useDesignSystems((s) => s.systems);
  const dropHandler = useRef<((file: File) => void) | null>(null);
  const [dragging, setDragging] = useState(false);

  const registerDrop = useCallback((handler: ((file: File) => void) | null) => {
    dropHandler.current = handler;
  }, []);

  const rawCards: StartCard[] = systems.length
    ? [
        ...systems.map(systemCard),
        {
          key: 'plain',
          name: uiText('Plain'),
          layout: 'title' as LayoutId,
          onPick: () => void start('title'),
        },
      ]
    : START_LAYOUTS.map((layout) => ({
        key: layout,
        name: uiText(LAYOUT_NAMES[layout]),
        layout,
        onPick: () => void start(layout),
      }));

  const cards: EmptyScreenCard[] = rawCards.map((card) => ({
    key: card.key,
    label: card.name,
    swatches: card.swatches,
    onSelect: card.onPick,
    tileClassName: 'p-1.5',
    preview: <StartCardSlide layout={card.layout} className="w-full" />,
  }));

  const onDragOver = (e: DragEvent<HTMLDivElement>): void => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    setDragging(true);
  };

  const onDragLeave = (e: DragEvent<HTMLDivElement>): void => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>): void => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) dropHandler.current?.(file);
  };

  return (
    <EmptyScreen
      title={startDeckHeading(agent)}
      description={startDeckLine({ systems: systems.length, agent })}
      cards={cards}
      action={<ImportPanel registerDrop={registerDrop} />}
      autoFocusFirst
      attrs={{ 'data-open-handoff-empty-deck': '' }}
      className={cn(dragging && 'outline-2 outline-dashed -outline-offset-8 outline-chrome-accent')}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    />
  );
}
