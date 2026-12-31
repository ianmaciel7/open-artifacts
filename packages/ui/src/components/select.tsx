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
    <SelectPrimitive.Trigger data-slot="select-trigger" className={cn(inputClass, 'flex items-center justify-between gap-1 text-left', className)} {...props}>
      {children}
      <SelectPrimitive.Icon>
        <ChevronDown className="size-3.5 text-fg-subtle" />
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
      className="flex min-h-7 cursor-default select-none items-center gap-2 rounded-md px-2 py-1 outline-none data-[highlighted]:bg-hover data-[disabled]:text-fg-subtle"
      {...props}
    >
      <span className="flex size-4 shrink-0 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <Check className="size-3.5" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText className="min-w-0 break-words">{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}
