import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/** tailwind-merge, told about the utilities `theme.css` adds, so a later one replaces an earlier one. */
const merge = extendTailwindMerge({ extend: { theme: { radius: ['control'], shadow: ['popup'] } } });

/** Joins class names, dropping falsy values; of two utilities for the same thing the later one stays. */
export function cn(...values: ClassValue[]): string {
  return merge(clsx(values));
}
