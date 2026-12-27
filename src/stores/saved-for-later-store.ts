import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * A cart line the shopper parked for later. This is a client-side snapshot:
 * the item no longer exists server-side once it leaves the cart, so we keep
 * enough detail to render it and to put it back.
 */
export interface SavedItem {
  productId: string;
  variantId?: string | null;
  slug?: string;
  name: string;
  quantity: number;
  price: { amount: number; currency: string };
  image?: string | null;
  maxQuantity?: number;
}

interface SavedForLaterState {
  items: SavedItem[];
  /** Adds an item, replacing any existing entry for the same product and variant. */
  save: (item: SavedItem) => void;
  remove: (item: Pick<SavedItem, 'productId' | 'variantId'>) => void;
  clear: () => void;
}

function isSameLine(
  a: Pick<SavedItem, 'productId' | 'variantId'>,
  b: Pick<SavedItem, 'productId' | 'variantId'>,
) {
  return a.productId === b.productId && (a.variantId ?? null) === (b.variantId ?? null);
}

export const useSavedForLaterStore = create<SavedForLaterState>()(
  persist(
    (set) => ({
      items: [],

      save: (item) =>
        set((state) => {
          // The same product can be parked twice: again later, or from a sale and a regular line.
          const parked = state.items.find((entry) => isSameLine(entry, item))?.quantity ?? 0;
          return {
            items: [
              { ...item, quantity: item.quantity + parked },
              ...state.items.filter((entry) => !isSameLine(entry, item)),
            ],
          };
        }),

      remove: (item) =>
        set((state) => ({
          items: state.items.filter((entry) => !isSameLine(entry, item)),
        })),

      clear: () => set({ items: [] }),
    }),
    {
      name: 'saved-for-later-storage',
      partialize: (state) => ({ items: state.items }),
    },
  ),
);

/** True when the product is currently parked in the saved list. */
export function selectIsSaved(productId: string) {
  return (state: SavedForLaterState) => state.items.some((entry) => entry.productId === productId);
}
