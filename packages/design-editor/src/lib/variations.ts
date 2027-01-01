/** "Request variations": what the form asks of the person's agent. */

export const VARIATION_COUNTS = [1, 2, 3, 4, 5] as const;
export const VARIATION_RANGES = ['refine', 'explore', 'reimagine'] as const;
export const VARIATION_ASPECTS = ['layout', 'colors', 'text', 'fonts', 'images'] as const;
export type VariationRange = (typeof VARIATION_RANGES)[number];
export type VariationAspect = (typeof VARIATION_ASPECTS)[number];

/** The one-tap choices: each is a set of aspects. None pressed means anything may change. */
export const VARIATION_PRESETS = { layout: ['layout'], colors: ['colors'], style: ['colors', 'fonts', 'images'] } as const satisfies Record<string, readonly VariationAspect[]>;
export type VariationPreset = keyof typeof VARIATION_PRESETS;

export function presetOf(aspects: readonly VariationAspect[]): VariationPreset | null {
  const same = (set: readonly VariationAspect[]): boolean => set.length === aspects.length && set.every((aspect) => aspects.includes(aspect));
  return (Object.keys(VARIATION_PRESETS) as VariationPreset[]).find((id) => same(VARIATION_PRESETS[id])) ?? null;
}

/** Longest free note, so the whole request stays under the Ask limit. */
export const VARIATION_NOTE_LIMIT = 1000;

const RANGE: Record<VariationRange, string> = {
  refine: 'Refine: small changes, close to the original.',
  explore: 'Explore: clearly different takes on the same idea.',
  reimagine: 'Reimagine: question the original and try a different direction.',
};

const ASPECT: Record<VariationAspect, string> = { layout: 'layout', colors: 'colors', text: 'text content', fonts: 'fonts', images: 'images' };

export function variationsRequest(ask: { board: string; count: number; range: VariationRange; aspects: readonly VariationAspect[]; note: string }): string {
  const may = VARIATION_ASPECTS.filter((aspect) => ask.aspects.includes(aspect));
  const keep = VARIATION_ASPECTS.filter((aspect) => !ask.aspects.includes(aspect));
  const note = ask.note.trim().slice(0, VARIATION_NOTE_LIMIT);
  return [
    `Make ${ask.count} ${ask.count === 1 ? 'variation' : 'variations'} of the artboard ${ask.board}.`,
    RANGE[ask.range],
    `Change only: ${may.map((aspect) => ASPECT[aspect]).join(', ')}.${keep.length ? ` Keep the same: ${keep.map((aspect) => ASPECT[aspect]).join(', ')}.` : ''}`,
    'Add each as a new artboard beside the original and leave the original as it is.',
    'Title each one with the original title, a letter and a short name of what is different (like "Home \u00b7 A \u00b7 Editorial").',
    'Make them really differ from each other, check each one by picture, then say in one line what each changed.',
    ...(note ? [note] : []),
  ].join('\n');
}
