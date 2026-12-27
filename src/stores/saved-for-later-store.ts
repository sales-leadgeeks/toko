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
  /** Lines on their way to the cart, wherever the list is shown at the moment. Not stored. */
  moving: string[];
  setMoving: (item: Pick<SavedItem, 'productId' | 'variantId'>, isMoving: boolean) => void;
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

export const savedItemKey = ({
  productId,
  variantId,
}: Pick<SavedItem, 'productId' | 'variantId'>) => `${productId}:${variantId ?? 'base'}`;

const STORAGE_KEY = 'saved-for-later-storage';

/**
 * Takes over what other tabs stored. A parked item is in no cart any more, so a tab that wrote its
 * own older list would lose it for good.
 */
function readSharedList() {
  void useSavedForLaterStore.persist?.rehydrate();
}

/** Shows this tab what other tabs parked or moved. Returns how to stop. */
export function followSavedItems(): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY && event.newValue) readSharedList();
  };
  // The list can have changed while this tab showed another page.
  readSharedList();
  window.addEventListener('storage', onStorage);
  window.addEventListener('pageshow', readSharedList);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('pageshow', readSharedList);
  };
}

export const useSavedForLaterStore = create<SavedForLaterState>()(
  persist(
    (set) => ({
      items: [],
      moving: [],

      setMoving: (item, isMoving) => {
        // Every change writes the whole list, this one too.
        readSharedList();
        set((state) => ({
          moving: [
            ...state.moving.filter((key) => key !== savedItemKey(item)),
            ...(isMoving ? [savedItemKey(item)] : []),
          ],
        }));
      },

      save: (item) => {
        readSharedList();
        set((state) => {
          // The same product can be parked twice: again later, or from a sale and a regular line.
          const parked = state.items.find((entry) => isSameLine(entry, item))?.quantity ?? 0;
          return {
            items: [
              { ...item, quantity: item.quantity + parked },
              ...state.items.filter((entry) => !isSameLine(entry, item)),
            ],
          };
        });
      },

      remove: (item) => {
        readSharedList();
        set((state) => ({
          items: state.items.filter((entry) => !isSameLine(entry, item)),
        }));
      },

      clear: () => set({ items: [] }),
    }),
    {
      name: STORAGE_KEY,
      partialize: (state) => ({ items: state.items }),
    },
  ),
);

/** True when the product is currently parked in the saved list. */
export function selectIsSaved(productId: string) {
  return (state: SavedForLaterState) => state.items.some((entry) => entry.productId === productId);
}
