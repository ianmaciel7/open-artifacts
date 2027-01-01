/*
 * shadcn's `badge` (the outline variant), with the kit's look.
 */
import { cn } from '#lib/utils';

export function Badge({ className, ...props }: React.ComponentProps<'span'>) {
  return <span data-slot="badge" className={cn('inline-flex h-5 w-fit shrink-0 items-center rounded-4xl border border-border px-2 text-xs font-medium whitespace-nowrap text-fg-muted', className)} {...props} />;
}
