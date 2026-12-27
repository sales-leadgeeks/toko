/**
 * The cart this browser uses. Prices and lines live on the server; this only knows the ids.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { ApiClientError, getAccessToken } from '../lib/api/apiClient';
import { cartApi } from '../lib/api/services';

/** A cart that became an order. The API keeps its lines, so they are removed from here. */
interface OrderedCart {
  cartId: string;
  itemIds: string[];
}

interface CartStore {
  cartId: string | null;
  /** Set while the cart belongs to nobody. Null once it belongs to an account. */
  anonId: string | null;
  /** Ordered carts whose lines are still to be removed on the server. */
  orderedCarts: OrderedCart[];

  /** Adopts a cart that belongs to the account. */
  setCartId: (cartId: string) => void;
  /** Forgets everything about carts, for the next person using this browser. */
  clearCart: () => void;
  /** The cart became an order: forgets it and empties it on the server, in the background. */
  finishOrder: (cartId: string, itemIds: string[]) => void;
  /**
   * The cart id, creating a cart when there is none (first visit, or after an order). For a
   * signed-in customer the cart belongs to the account: the API hands out the one it already has.
   * `goneCartId` names a cart that no longer exists and must be replaced.
   */
  ensureCart: (goneCartId?: string) => Promise<string>;
  /** `ensureCart` ahead of time; a failure is retried when an item is added. */
  initGuestCart: () => Promise<void>;
  /** After signing in: the account's cart, with what the guest had added. */
  mergeGuestCart: () => Promise<string | null>;
}

/** Concurrent callers share one request, so a page never creates two carts. */
let pendingCart: Promise<string> | null = null;
let pendingCleanup: Promise<void> | null = null;
/** Changes when the carts are cleared, so an answer that arrives later is not stored. */
let generation = 0;

async function emptyOrderedCart({ cartId, itemIds }: OrderedCart) {
  await Promise.all([
    ...itemIds.map((itemId) => cartApi.removeItem(cartId, itemId)),
    cartApi.removeVoucher(cartId),
  ]);
}

const isGone = (error: unknown) => error instanceof ApiClientError && error.status === 404;

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => {
      /** Resolves in any case; what could not be emptied stays in `orderedCarts`. */
      const emptyOrderedCarts = () => {
        pendingCleanup ??= (async () => {
          for (const ordered of get().orderedCarts) {
            try {
              await emptyOrderedCart(ordered);
            } catch (error) {
              if (!isGone(error)) continue;
            }
            set({ orderedCarts: get().orderedCarts.filter((other) => other !== ordered) });
          }
        })().finally(() => {
          pendingCleanup = null;
        });
        return pendingCleanup;
      };

      const resolveCart = async (goneCartId?: string): Promise<string> => {
        const startedIn = generation;
        const store = (cart: { cartId: string; anonId: string | null }) => {
          if (generation === startedIn) set(cart);
        };

        let { cartId, anonId } = get();
        if (!cartId || cartId === goneCartId) {
          const created = await cartApi.createCart();
          ({ cartId, anonId } = created);
          store({ cartId, anonId });
        }
        if (!anonId || !getAccessToken()) return cartId;

        // The account's cart can be the one just ordered. Never take it over with its old lines:
        // stay with the separate cart and try again next time.
        await emptyOrderedCarts();
        if (get().orderedCarts.length > 0) return cartId;
        try {
          const merged = await cartApi.mergeCart({ cartId });
          store({ cartId: merged.cartId, anonId: null });
          return merged.cartId;
        } catch (error) {
          if (isGone(error) && !goneCartId) return resolveCart(cartId);
          // Shopping goes on with the separate cart, which is offered to the account again later.
          return cartId;
        }
      };

      return {
        cartId: null,
        anonId: null,
        orderedCarts: [],

        setCartId: (cartId) => set({ cartId, anonId: null }),

        clearCart: () => {
          generation += 1;
          pendingCart = null;
          set({ cartId: null, anonId: null, orderedCarts: [] });
        },

        finishOrder: (cartId, itemIds) => {
          const { cartId: current, orderedCarts } = get();
          set({
            orderedCarts: [...orderedCarts, { cartId, itemIds }],
            ...(current === cartId && { cartId: null, anonId: null }),
          });
          void emptyOrderedCarts();
        },

        ensureCart: async (goneCartId) => {
          const { cartId, anonId } = get();
          const isSettled = !anonId || !getAccessToken();
          if (cartId && cartId !== goneCartId && isSettled && !pendingCart) return cartId;

          const request = (pendingCart ??= resolveCart(goneCartId));
          try {
            return await request;
          } finally {
            if (pendingCart === request) pendingCart = null;
          }
        },

        initGuestCart: async () => {
          try {
            await get().ensureCart();
          } catch {
            // Tried again when an item is added.
          }
        },

        mergeGuestCart: async () => {
          try {
            const cartId = await get().ensureCart();
            // A request that started before the sign-in answers with the guest's cart.
            return get().anonId ? await get().ensureCart() : cartId;
          } catch {
            return null;
          }
        },
      };
    },
    {
      name: 'cart-storage',
      partialize: ({ cartId, anonId, orderedCarts }) => ({ cartId, anonId, orderedCarts }),
    },
  ),
);
