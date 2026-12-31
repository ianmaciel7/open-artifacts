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
        'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full bg-line-strong p-0.5 transition-colors data-[checked]:bg-accent disabled:opacity-40',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb data-slot="switch-thumb" className="size-3 rounded-full bg-white shadow transition-transform data-[checked]:translate-x-3" />
    </SwitchPrimitive.Root>
  );
}
