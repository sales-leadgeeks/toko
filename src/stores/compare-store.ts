import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const MAX_COMPARE_ITEMS = 3;

interface CompareState {
  /** Slugs of the selected products (the API finds a product by slug), in insertion order, capped at MAX_COMPARE_ITEMS. */
  slugs: string[];
  add: (slug: string) => void;
  remove: (slug: string) => void;
  toggle: (slug: string) => void;
  clear: () => void;
}

export const useCompareStore = create<CompareState>()(
  persist(
    (set, get) => ({
      slugs: [],

      add: (slug) =>
        set((state) => {
          if (state.slugs.includes(slug) || state.slugs.length >= MAX_COMPARE_ITEMS) {
            return state;
          }
          return { slugs: [...state.slugs, slug] };
        }),

      remove: (slug) =>
        set((state) => ({
          slugs: state.slugs.filter((selected) => selected !== slug),
        })),

      toggle: (slug) => {
        const { slugs, add, remove } = get();
        if (slugs.includes(slug)) {
          remove(slug);
        } else {
          add(slug);
        }
      },

      clear: () => set({ slugs: [] }),
    }),
    {
      name: 'compare-storage',
      // Version 0 stored product ids, which the API cannot look up.
      version: 1,
      migrate: () => ({ slugs: [] }),
      partialize: (state) => ({ slugs: state.slugs }),
    },
  ),
);

/** True when the product is currently selected for comparison. */
export function selectIsComparing(slug: string) {
  return (state: CompareState) => state.slugs.includes(slug);
}

/** True when the comparison slots are full (and this product is not already in). */
export function selectIsCompareFull(slug: string) {
  return (state: CompareState) =>
    state.slugs.length >= MAX_COMPARE_ITEMS && !state.slugs.includes(slug);
}
