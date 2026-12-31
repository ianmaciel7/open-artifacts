/*
 * shadcn's `input` (Base UI base), with the kit's look. Editors use `TextInput` and `CommitInput` from
 * `../fields.tsx`, which add what the kit's fields do: the wheel on numbers and committing on Enter or blur.
 */
import { Input as InputPrimitive } from '@base-ui/react/input';
import { cn } from '#lib/utils';

/** The look of a single-line field; the select's trigger wears it too. */
export const inputClass =
  'h-7 w-full min-w-0 rounded-control border border-line bg-surface-2 px-2 text-[13px] text-fg outline-none placeholder:text-fg-subtle focus:border-accent focus:bg-surface';

export function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return <InputPrimitive data-slot="input" className={cn(inputClass, className)} {...props} />;
}
