/*
 * shadcn's `select` (Base UI base), with the kit's look. Editors use `SelectInput` from `../fields.tsx`, which adds the
 * spoken value and Escape inside a popup. The popup's surface (`POPUP_CLASS`) comes from the caller.
 */
import { Select as SelectPrimitive } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '#lib/utils';
import { inputClass } from './input.tsx';

export const Select = SelectPrimitive.Root;

export function SelectValue(props: SelectPrimitive.Value.Props) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

export function SelectTrigger({ className, children, ...props }: Omit<SelectPrimitive.Trigger.Props, 'className'> & { className?: string }) {
  return (
    <SelectPrimitive.Trigger data-slot="select-trigger" className={cn(inputClass, 'flex select-none items-center justify-between gap-1.5 py-2 pr-2 text-left text-sm md:text-sm', className)} {...props}>
      {children}
      <SelectPrimitive.Icon>
        <ChevronDown className="size-4 text-muted-foreground" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

export function SelectContent({ className, children, ...props }: Omit<SelectPrimitive.Popup.Props, 'className'> & { className?: string }) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner sideOffset={4} className="z-[1000]" alignItemWithTrigger={false}>
        <SelectPrimitive.Popup
          data-slot="select-content"
          className={cn('max-h-80 min-w-[min(8rem,var(--available-width))] max-w-[var(--available-width)] overflow-auto', className)}
          {...props}
        >
          <SelectPrimitive.List>{children}</SelectPrimitive.List>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
}

export function SelectItem({ children, ...props }: Omit<SelectPrimitive.Item.Props, 'className'>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className="relative flex w-full cursor-default select-none items-center gap-1.5 rounded-md py-1 pr-8 pl-1.5 text-sm outline-none data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50"
      {...props}
    >
      <SelectPrimitive.ItemText className="min-w-0 flex-1 break-words">{children}</SelectPrimitive.ItemText>
      <span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <Check className="size-4" />
        </SelectPrimitive.ItemIndicator>
      </span>
    </SelectPrimitive.Item>
  );
}
