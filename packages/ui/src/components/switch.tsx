/*
 * shadcn's `switch` (Base UI base), with the kit's look. Editors use `SwitchInput` from `../fields.tsx`, which adds the
 * held-Enter guard.
 */
import { Switch as SwitchPrimitive } from '@base-ui/react/switch';
import { cn } from '#lib/utils';

export function Switch({ className, ...props }: Omit<SwitchPrimitive.Root.Props, 'className'> & { className?: string }) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'relative inline-flex h-[18.4px] w-[32px] shrink-0 items-center rounded-full border border-transparent bg-input outline-none transition-all focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:bg-primary disabled:opacity-50 dark:bg-input/80 dark:data-checked:bg-primary',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb data-slot="switch-thumb" className="pointer-events-none block size-4 rounded-full bg-white transition-transform data-checked:translate-x-[calc(100%-2px)]" />
    </SwitchPrimitive.Root>
  );
}
