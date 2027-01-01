import { create } from 'zustand';

/** The artboard whose "Request variations" form is open. */
export const useVariations = create<{ board: string | null }>()(() => ({ board: null }));
