/*
 * shadcn's `item` (media, title, description, actions) and its group, with the kit's look: one bordered list.
 */
import { cn } from '#lib/utils';

type Props = React.ComponentProps<'div'>;

export function ItemGroup({ className, ...props }: Props) {
  return <div role="list" data-slot="item-group" className={cn('flex w-full flex-col divide-y divide-border overflow-hidden rounded-lg border border-border', className)} {...props} />;
}
export function Item({ className, ...props }: Props) {
  return <div role="listitem" data-slot="item" className={cn('flex w-full items-center gap-3 px-3 py-2.5 text-sm', className)} {...props} />;
}
export function ItemMedia({ className, ...props }: Props) {
  return <div data-slot="item-media" className={cn('flex shrink-0 items-center justify-center', className)} {...props} />;
}
export function ItemContent({ className, ...props }: Props) {
  return <div data-slot="item-content" className={cn('flex min-w-0 flex-1 flex-col gap-0.5', className)} {...props} />;
}
export function ItemTitle({ className, ...props }: Props) {
  return <div data-slot="item-title" className={cn('flex min-w-0 items-center gap-2 font-medium leading-snug', className)} {...props} />;
}
export function ItemDescription({ className, ...props }: Props) {
  return <div data-slot="item-description" className={cn('truncate text-xs text-fg-muted', className)} {...props} />;
}
export function ItemActions({ className, ...props }: Props) {
  return <div data-slot="item-actions" className={cn('flex shrink-0 items-center gap-2', className)} {...props} />;
}
