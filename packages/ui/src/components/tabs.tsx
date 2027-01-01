/*
 * shadcn's `tabs` (Base UI base). Editors use `Tabs` from `../layout.tsx`, which adds the bar, its trailing controls
 * and the panel's focus ring and exit.
 */
import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';
import { cn } from '#lib/utils';

export const Tabs = TabsPrimitive.Root;
export const TabsContent = TabsPrimitive.Panel;

export function TabsList({ className, ...props }: Omit<TabsPrimitive.List.Props, 'className'> & { className?: string }) {
  return <TabsPrimitive.List data-slot="tabs-list" className={cn('relative inline-flex h-8 w-fit items-center rounded-lg bg-muted p-[3px]', className)} {...props} />;
}

export function TabsTrigger(props: Omit<TabsPrimitive.Tab.Props, 'className'>) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className="inline-flex h-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-transparent px-1.5 py-0.5 text-sm font-medium text-fg-muted outline-none transition-all hover:text-fg focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-active:bg-background data-active:text-fg data-active:shadow-sm dark:data-active:bg-input/30"
      {...props}
    />
  );
}
