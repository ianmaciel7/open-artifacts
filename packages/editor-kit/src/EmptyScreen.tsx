/**
 * Unified empty screen shared by Slides, Design, Data, Design System, Motion
 * and Whiteboard: one title ("Nothing here yet", localized), one sentence,
 * optional choice cards keeping each editor's own thumbnails, and an optional
 * import/secondary action rendered as a link below.
 */

import {
  useEffect,
  useId,
  useRef,
  type DragEventHandler,
  type MouseEventHandler,
  type PointerEventHandler,
  type ReactNode,
} from 'react';
import { cn } from '@openhandoff/ui';
import { moveAmongCards } from './start-cards.ts';

export type EmptyScreenAttrs = Record<string, string | boolean | undefined>;

export interface EmptyScreenCard {
  /** Stable React key. */
  key: string;
  /** Visible label centered below the card's thumbnail tile. */
  label: string;
  /** Tooltip / title attribute (defaults to `label`). */
  tooltip?: string;
  /** Existing editor thumbnail rendered inside the tile (hidden from screen readers). */
  preview: ReactNode;
  /** Optional color swatches rendered inline before the label. */
  swatches?: readonly string[];
  /** Click handler in button mode, or change handler in radio mode. */
  onSelect?: () => void;
  /** Radio value when `EmptyScreen.radioName` is set. */
  value?: string;
  /** Highlights the card with the current accent border. */
  selected?: boolean;
  /** Disables the card button or radio input. */
  disabled?: boolean;
  /** Extra classes on the card element. */
  className?: string;
  /** Extra classes on the thumbnail tile container. */
  tileClassName?: string;
  /** Extra DOM attributes forwarded onto the card element (`data-*`, `aria-current`, etc.). */
  attrs?: EmptyScreenAttrs;
}

export interface EmptyScreenAction {
  /** Link label shown below the cards. */
  label: string;
  onClick: () => void;
  disabled?: boolean;
  attrs?: EmptyScreenAttrs;
}

export interface EmptyScreenProps {
  /** Same localized title across all empty screens ("Nothing here yet"). */
  title: ReactNode;
  /** One concise sentence below the title. */
  description?: ReactNode;
  /** Optional choice cards when the artifact type offers starting choices. */
  cards?: readonly EmptyScreenCard[];
  /** When set, renders cards as a radio group (`<label><input type="radio" /></label>`). */
  radioName?: string;
  /** Extra classes on the cards group container. */
  cardsClassName?: string;
  /** Import or secondary action rendered as a clean link below the cards, or custom JSX. */
  action?: EmptyScreenAction | ReactNode;
  /** Optional content below the action (e.g. picked files list or status). */
  children?: ReactNode;
  /** Moves focus to the first card on mount when nothing else holds focus. */
  autoFocusFirst?: boolean;
  /** Heading element level (`h2` by default). */
  headingAs?: 'h1' | 'h2';
  /** Extra classes on the outer container. */
  className?: string;
  /** Extra classes on the centered inner column. */
  contentClassName?: string;
  /** Extra DOM attributes on the outer container. */
  attrs?: EmptyScreenAttrs;
  /** Extra DOM attributes on the centered inner column. */
  contentAttrs?: EmptyScreenAttrs;
  onDragOver?: DragEventHandler<HTMLDivElement>;
  onDragLeave?: DragEventHandler<HTMLDivElement>;
  onDrop?: DragEventHandler<HTMLDivElement>;
  onContentPointerDown?: PointerEventHandler<HTMLDivElement>;
  onContentDoubleClick?: MouseEventHandler<HTMLDivElement>;
}

/** Shared link button styling for secondary / import actions below empty-screen cards. */
export const EMPTY_SCREEN_LINK_CLASS =
  'cursor-pointer rounded-sm bg-transparent px-1 py-0.5 text-[13px] font-medium text-chrome-accent transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-chrome-focus disabled:cursor-default disabled:opacity-50 disabled:no-underline';

/** Clean link-styled button used for import or secondary actions on empty screens. */
export function EmptyScreenLink({
  children,
  className,
  onClick,
  disabled,
  attrs,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  attrs?: EmptyScreenAttrs;
}): ReactNode {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(EMPTY_SCREEN_LINK_CLASS, className)}
      {...attrs}
    >
      {children}
    </button>
  );
}

function isActionSpec(action: EmptyScreenProps['action']): action is EmptyScreenAction {
  return typeof action === 'object' && action !== null && 'label' in action && 'onClick' in action && typeof action.onClick === 'function';
}

function CardLabel({ card }: { card: EmptyScreenCard }): ReactNode {
  return (
    <span
      data-start-name=""
      title={card.tooltip ?? card.label}
      className={cn(
        'mt-2 flex max-w-full items-center justify-center gap-1.5 text-center text-[13px] leading-snug transition-colors',
        card.selected
          ? 'font-medium text-chrome-fg'
          : 'text-chrome-muted group-hover:text-chrome-fg group-focus-visible:text-chrome-fg group-has-[:focus-visible]:text-chrome-fg',
      )}
    >
      {card.swatches?.length ? (
        <span aria-hidden="true" className="flex shrink-0">
          {card.swatches.map((color, index) => (
            <span
              key={index}
              className={cn('size-2.5 rounded-full ring-1 ring-line', index > 0 && '-ml-0.5')}
              style={{ background: color }}
            />
          ))}
        </span>
      ) : null}
      <span className="min-w-0 truncate">{card.label}</span>
    </span>
  );
}

function CardTile({ card }: { card: EmptyScreenCard }): ReactNode {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-[92px] w-full items-center justify-center overflow-hidden rounded-[12px] border bg-chrome p-2.5 transition-colors',
        card.selected
          ? 'border-chrome-accent ring-2 ring-chrome-accent/30'
          : 'border-chrome-line group-hover:border-chrome-accent/60',
        'group-focus-visible:ring-2 group-focus-visible:ring-chrome-focus group-has-[:focus-visible]:ring-2 group-has-[:focus-visible]:ring-chrome-focus',
        card.tileClassName,
      )}
    >
      {card.preview}
    </span>
  );
}

/**
 * Shared empty screen layout: centered title, one sentence, optional choice
 * cards (2-up on narrow screens, single centered row on wide screens), and an
 * optional link action below.
 */
export function EmptyScreen({
  title,
  description,
  cards,
  radioName,
  cardsClassName,
  action,
  children,
  autoFocusFirst = false,
  headingAs = 'h2',
  className,
  contentClassName,
  attrs,
  contentAttrs,
  onDragOver,
  onDragLeave,
  onDrop,
  onContentPointerDown,
  onContentDoubleClick,
}: EmptyScreenProps): ReactNode {
  const firstRef = useRef<HTMLButtonElement>(null);
  const lineId = useId();
  const titleId = useId();

  useEffect(() => {
    if (!autoFocusFirst || radioName) return;
    if (document.hasFocus() && (document.activeElement === document.body || document.activeElement === null)) {
      firstRef.current?.focus({ preventScroll: true });
    }
  }, [autoFocusFirst, radioName]);

  const Heading = headingAs;
  const groupLabelledBy = description ? lineId : titleId;
  const hasCards = !!cards && cards.length > 0;

  return (
    <div
      data-open-handoff-empty-screen=""
      className={cn('flex min-w-0 flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-8 text-center', className)}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      {...attrs}
    >
      <div
        className={cn('m-auto flex w-full max-w-[660px] flex-col items-center', contentClassName)}
        onPointerDown={onContentPointerDown}
        onDoubleClick={onContentDoubleClick}
        {...contentAttrs}
      >
        <div className="flex flex-col items-center gap-1.5 text-center">
          <Heading id={titleId} className="text-[18px] font-semibold leading-snug tracking-tight text-chrome-fg">
            {title}
          </Heading>
          {description ? (
            <p id={lineId} className="max-w-md text-[14px] leading-relaxed text-chrome-muted">
              {description}
            </p>
          ) : null}
        </div>

        {hasCards ? (
          <div
            role={radioName ? 'radiogroup' : 'group'}
            aria-labelledby={groupLabelledBy}
            onKeyDown={radioName ? undefined : moveAmongCards}
            className={cn(
              'mt-6 grid w-full max-w-[332px] grid-cols-2 gap-3.5 sm:flex sm:max-w-none sm:flex-wrap sm:justify-center sm:gap-4',
              cardsClassName,
            )}
          >
            {cards.map((card, index) => {
              const cardClass = cn(
                'group flex w-full flex-col items-center rounded-[12px] text-center outline-none sm:w-[144px]',
                card.disabled ? 'cursor-default opacity-50' : 'cursor-pointer',
                card.className,
              );
              if (radioName) {
                return (
                  <label
                    key={card.key}
                    className={cardClass}
                    data-checked={card.selected ? '' : undefined}
                    {...card.attrs}
                  >
                    <input
                      type="radio"
                      className="peer sr-only"
                      name={radioName}
                      value={card.value ?? card.key}
                      checked={!!card.selected}
                      disabled={card.disabled}
                      onChange={() => card.onSelect?.()}
                    />
                    <CardTile card={card} />
                    <CardLabel card={card} />
                  </label>
                );
              }
              return (
                <button
                  key={card.key}
                  ref={index === 0 ? firstRef : undefined}
                  type="button"
                  disabled={card.disabled}
                  data-first-step={index === 0 ? '' : undefined}
                  className={cardClass}
                  onClick={card.onSelect}
                  {...card.attrs}
                >
                  <CardTile card={card} />
                  <CardLabel card={card} />
                </button>
              );
            })}
          </div>
        ) : null}

        {action ? (
          <div className="mt-5 flex justify-center">
            {isActionSpec(action) ? (
              <EmptyScreenLink onClick={action.onClick} disabled={action.disabled} attrs={action.attrs}>
                {action.label}
              </EmptyScreenLink>
            ) : (
              action
            )}
          </div>
        ) : null}

        {children ? <div className="mt-5 flex w-full flex-col items-center gap-4">{children}</div> : null}
      </div>
    </div>
  );
}
