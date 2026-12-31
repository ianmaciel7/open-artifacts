/**
 * The `cn` that shadcn components import. It is the kit's own: it joins class names and does not merge conflicting
 * Tailwind utilities, so a `className` passed by a caller behaves as it did before shadcn. A component from the
 * registry that relies on `tailwind-merge` to override its classes needs that changed when it is added.
 */
export { cn } from '../cn.ts';
