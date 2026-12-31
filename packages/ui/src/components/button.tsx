/*
 * shadcn's `button` (Base UI base), with the kit's variants and sizes. Editors use `Button` and `IconButton` from
 * `../button.tsx`, which add what every button of the kit does: focus return, the held-Enter guard and the tooltip.
 */
import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '#lib/utils';

/** What the variants that carry a text label share. */
const TEXT = 'select-none whitespace-nowrap font-medium transition-[background,filter] disabled:opacity-45';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center rounded-control focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:pointer-events-none',
  {
    variants: {
      variant: {
        default: `${TEXT} bg-accent text-accent-fg hover:brightness-110 active:brightness-95`,
        outline: `${TEXT} bg-surface border border-line hover:bg-hover`,
        secondary: `${TEXT} bg-surface-2 hover:bg-hover`,
        ghost: `${TEXT} bg-transparent hover:bg-hover`,
        destructive: `${TEXT} bg-danger text-white hover:brightness-110`,
        /** A square button that holds an icon alone. */
        icon: 'text-fg-muted transition-colors hover:bg-hover hover:text-fg disabled:opacity-40',
      },
      size: {
        sm: 'h-6 px-2 text-xs gap-1',
        default: 'h-7 px-2.5 text-[13px] gap-1.5',
        lg: 'h-8 px-3 text-[13px] gap-2',
        'icon-sm': 'size-6',
        icon: 'size-7',
        'icon-lg': 'size-8',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export function Button({ className, variant, size, ...props }: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return <ButtonPrimitive data-slot="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
