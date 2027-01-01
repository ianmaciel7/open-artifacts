/** Which elements of an artboard a write changed or added, so the agent's work is marked on them. */

import type { HtmlElement, TemplateModel } from '@openhandoff/dc';

/** More than this many separate places is a rewrite: mark the whole artboard instead. */
const MAX_TOUCHED = 8;

/** An element by what it says itself: tag, attributes and its own text, not its children. */
function ownText(element: HtmlElement): string {
  const attrs = element.attrs.map((a) => `${a.name}=${a.value}`).join(' ');
  const text = element.children.map((child) => (child.type === 'text' ? child.value.trim() : '')).join('');
  return `${element.tag} ${attrs} ${text}`;
}

/**
 * The tids, in `after`, of the outermost elements that are new or say something else than before.
 * `null`: not known (nothing visible to point at, or too much changed).
 */
export function changedElements(before: TemplateModel, after: TemplateModel): number[] | null {
  const left = new Map<string, number>();
  for (const element of before.elements) left.set(ownText(element), (left.get(ownText(element)) ?? 0) + 1);
  const changed = new Set<HtmlElement>();
  const out: number[] = [];
  after.elements.forEach((element, tid) => {
    const key = ownText(element);
    const count = left.get(key) ?? 0;
    if (count) left.set(key, count - 1);
    else {
      changed.add(element);
      // Elements come in document order, so an outer changed element was seen first.
      for (let up = element.parent; up; up = up.parent) if (changed.has(up)) return;
      out.push(tid);
    }
  });
  return out.length && out.length <= MAX_TOUCHED ? out : null;
}
