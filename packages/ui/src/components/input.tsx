/*
 * shadcn's `input` (Base UI base), with the kit's look. Editors use `TextInput` and `CommitInput` from
 * `../fields.tsx`, which add what the kit's fields do: the wheel on numbers and committing on Enter or blur.
 */
import { Input as InputPrimitive } from '@base-ui/react/input';
import { cn } from '#lib/utils';

/** The look of a single-line field; the select's trigger wears it too. */
export const inputClass =
  'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base text-fg outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80';

export function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return <InputPrimitive data-slot="input" className={cn(inputClass, className)} {...props} />;
}
