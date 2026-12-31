import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn.ts';
import { Button as ShadcnButton } from './components/button.tsx';
import { Tooltip } from './tooltip.tsx';
import { withRepeatGuard } from './keys.ts';
import { ariaPressed } from './pressed.ts';
import { useFocusReturn } from './focus-return.ts';

export { useFocusReturn };

/** Visual weight of a button. `soft`: a light grey fill and no border, a pill beside a row. */
export type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger';
/** Height of a button: `sm` 24px, `md` 28px, `lg` 32px. */
export type ButtonSize = 'sm' | 'md' | 'lg';
/**
 * The label's colour on a `secondary`, `soft` or `ghost` button: an action that removes or stops something (`danger`),
 * or one that just worked (`success`). A colour class in `className` does not do it: the variant's own colour wins.
 */
export type ButtonTone = 'danger' | 'success';

/** The kit's variant names, as the shadcn button calls them. */
const VARIANTS = {
  primary: 'default',
  secondary: 'outline',
  soft: 'secondary',
  ghost: 'ghost',
  danger: 'destructive',
} as const satisfies Record<ButtonVariant, string>;

/** The label's colour on the variants that leave it to the tone. */
const TONES: Record<ButtonTone | 'none', string> = { none: 'text-fg', danger: 'text-danger', success: 'text-success' };
const TONED: ReadonlySet<ButtonVariant> = new Set(['secondary', 'soft', 'ghost']);

const SIZES = { sm: 'sm', md: 'default', lg: 'lg' } as const satisfies Record<ButtonSize, string>;

/** Props of {@link Button}. */
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** The label's colour on a `secondary`, `soft` or `ghost` button; the page's text colour when absent. */
  tone?: ButtonTone | undefined;
  /** Icon shown before the label. */
  icon?: ReactNode;
}

/** A text button. A held Enter presses it once. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', tone, icon, className, children, type = 'button', onKeyDown, ...rest },
  ref,
) {
  const kept = useFocusReturn(rest.disabled === true, ref);
  return (
    <ShadcnButton
      ref={kept}
      type={type}
      variant={VARIANTS[variant]}
      size={SIZES[size]}
      className={cn(TONED.has(variant) && TONES[tone ?? 'none'], className)}
      {...rest}
      onKeyDown={withRepeatGuard(onKeyDown)}
    >
      {icon}
      {children}
    </ShadcnButton>
  );
});

/** Props of {@link IconButton}. */
export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Accessible name; also the tooltip text. Required: icon-only buttons need a name. */
  label: string;
  /** The icon (a lucide component element). */
  icon: ReactNode;
  /** Keyboard shortcut shown in the tooltip, e.g. `⌘Z`. */
  shortcut?: string;
  /** Pressed state for toggle buttons (sets `aria-pressed`). */
  active?: boolean;
  size?: ButtonSize;
  /** Hide the tooltip (for buttons inside menus). */
  noTooltip?: boolean;
}

const ICON_SIZES = { sm: 'icon-sm', md: 'icon', lg: 'icon-lg' } as const satisfies Record<ButtonSize, string>;

/** A square icon-only button with a tooltip. A held Enter presses it once. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, shortcut, active, size = 'md', noTooltip, className, type = 'button', onKeyDown, ...rest },
  ref,
) {
  const kept = useFocusReturn(rest.disabled === true, ref);
  const button = (
    <ShadcnButton
      ref={kept}
      type={type}
      variant="icon"
      size={ICON_SIZES[size]}
      aria-label={label}
      aria-pressed={ariaPressed(active, rest['aria-haspopup'])}
      className={cn(active && 'bg-accent-soft text-accent hover:bg-accent-soft hover:text-accent', className)}
      {...rest}
      onKeyDown={withRepeatGuard(onKeyDown)}
    >
      {icon}
    </ShadcnButton>
  );
  if (noTooltip) return button;
  return <Tooltip label={label} shortcut={shortcut}>{button}</Tooltip>;
});
