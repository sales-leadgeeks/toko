import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiClientError, NetworkError, setAccessToken } from '@/lib/api/apiClient';
import { cartApi } from '@/lib/api/services';
import { useCartStore } from '@/stores/cart-store';

/**
 * A server like the Go one: a new cart belongs to nobody, a merge moves its lines into the
 * account's cart, and an ordered cart keeps its lines until somebody removes them.
 */
function fakeServer() {
  let created = 0;
  const lines = new Map<string, string[]>([['cart-account', []]]);
  const calls: string[] = [];
  vi.spyOn(cartApi, 'createCart').mockImplementation(async () => {
    created += 1;
    calls.push('create');
    lines.set(`cart-${created}`, []);
    return { cartId: `cart-${created}`, anonId: `anon-${created}` };
  });
  vi.spyOn(cartApi, 'mergeCart').mockImplementation(async ({ cartId }) => {
    calls.push(`merge:${cartId}`);
    if (!lines.has(cartId)) throw new ApiClientError('not found', 'NOT_FOUND', 404);
    lines.set('cart-account', [...new Set([...lines.get('cart-account')!, ...lines.get(cartId)!])]);
    return { cartId: 'cart-account' };
  });
  vi.spyOn(cartApi, 'removeItem').mockImplementation(async (cartId, itemId) => {
    calls.push(`remove:${itemId}`);
    lines.set(
      cartId,
      lines.get(cartId)!.filter((line) => line !== itemId),
    );
  });
  vi.spyOn(cartApi, 'removeVoucher').mockImplementation(async (cartId) => {
    calls.push(`voucher:${cartId}`);
  });
  return { lines, calls };
}

const cart = () => {
  const { cartId, anonId } = useCartStore.getState();
  return { cartId, anonId };
};

describe('the cart of a signed-in customer', () => {
  beforeEach(() => {
    localStorage.clear();
    useCartStore.getState().clearCart();
    setAccessToken('token');
  });

  afterEach(() => {
    setAccessToken(null);
    vi.restoreAllMocks();
  });

  it('is the account’s from the start', async () => {
    const { calls } = fakeServer();

    expect(await useCartStore.getState().ensureCart()).toBe('cart-account');

    expect(calls).toEqual(['create', 'merge:cart-1']);
    expect(cart()).toEqual({ cartId: 'cart-account', anonId: null });
  });

  it('is never merged into itself, which would expire it', async () => {
    const { calls } = fakeServer();
    await useCartStore.getState().ensureCart();
    calls.length = 0;

    await useCartStore.getState().ensureCart();
    await useCartStore.getState().mergeGuestCart();

    expect(calls).toEqual([]);
  });

  it('stays with nobody for a guest', async () => {
    setAccessToken(null);
    const { calls } = fakeServer();

    expect(await useCartStore.getState().ensureCart()).toBe('cart-1');

    expect(calls).toEqual(['create']);
    expect(cart()).toEqual({ cartId: 'cart-1', anonId: 'anon-1' });
  });

  it('is found again after signing out and in on the same page', async () => {
    const { lines } = fakeServer();
    await useCartStore.getState().ensureCart();
    lines.set('cart-account', ['line-a']);

    setAccessToken(null);
    useCartStore.getState().clearCart();
    setAccessToken('token-2');

    expect(await useCartStore.getState().mergeGuestCart()).toBe('cart-account');
    expect(lines.get('cart-account')).toEqual(['line-a']);
    expect(cart().cartId).toBe('cart-account');
  });

  it('takes over what a guest added before signing in', async () => {
    setAccessToken(null);
    const { lines } = fakeServer();
    await useCartStore.getState().ensureCart();
    lines.set('cart-1', ['line-guest']);

    setAccessToken('token');
    await useCartStore.getState().mergeGuestCart();

    expect(cart()).toEqual({ cartId: 'cart-account', anonId: null });
    expect(lines.get('cart-account')).toEqual(['line-guest']);
  });

  it('is merged when the sign-in overtakes the creation of the guest cart', async () => {
    setAccessToken(null);
    const { calls } = fakeServer();
    const guestCart = useCartStore.getState().ensureCart();
    setAccessToken('token');

    await useCartStore.getState().mergeGuestCart();
    await guestCart;

    expect(calls.filter((call) => call === 'create')).toHaveLength(1);
    expect(cart()).toEqual({ cartId: 'cart-account', anonId: null });
  });

  it('lets shopping go on when the account cannot be reached, and tries again', async () => {
    fakeServer();
    vi.mocked(cartApi.mergeCart).mockRejectedValueOnce(new NetworkError());

    expect(await useCartStore.getState().ensureCart()).toBe('cart-1');
    expect(cart()).toEqual({ cartId: 'cart-1', anonId: 'anon-1' });

    expect(await useCartStore.getState().ensureCart()).toBe('cart-account');
  });

  it('replaces a stored cart the API no longer has', async () => {
    fakeServer();
    useCartStore.setState({ cartId: 'cart-gone', anonId: 'anon-gone' });

    expect(await useCartStore.getState().ensureCart()).toBe('cart-account');
  });

  it('does not reach the next person when it arrives after signing out', async () => {
    fakeServer();
    let answer!: (value: { cartId: string }) => void;
    vi.mocked(cartApi.mergeCart).mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const pending = useCartStore.getState().ensureCart();
    await vi.waitFor(() => expect(cartApi.mergeCart).toHaveBeenCalled());

    setAccessToken(null);
    useCartStore.getState().clearCart();
    answer({ cartId: 'cart-account' });
    await pending;

    expect(cart()).toEqual({ cartId: null, anonId: null });
    expect(localStorage.getItem('cart-storage')).not.toContain('cart-account');
  });

  describe('after an order', () => {
    beforeEach(() => useCartStore.setState({ cartId: 'cart-account', anonId: null }));

    it('forgets the cart at once and empties it on the server', async () => {
      const { lines, calls } = fakeServer();
      lines.set('cart-account', ['line-a', 'line-b']);

      useCartStore.getState().finishOrder('cart-account', ['line-a', 'line-b']);

      expect(cart()).toEqual({ cartId: null, anonId: null });
      await vi.waitFor(() => expect(useCartStore.getState().orderedCarts).toEqual([]));
      expect(lines.get('cart-account')).toEqual([]);
      expect(calls).toContain('voucher:cart-account');
    });

    it('empties it before the account’s cart is used again', async () => {
      const { lines, calls } = fakeServer();
      lines.set('cart-account', ['line-a']);

      useCartStore.getState().finishOrder('cart-account', ['line-a']);
      expect(await useCartStore.getState().ensureCart()).toBe('cart-account');

      expect(calls.indexOf('remove:line-a')).toBeLessThan(calls.indexOf('merge:cart-1'));
      expect(lines.get('cart-account')).toEqual([]);
    });

    it('does not bring the ordered lines back when they could not be removed', async () => {
      const { lines } = fakeServer();
      lines.set('cart-account', ['line-a']);
      vi.mocked(cartApi.removeItem).mockRejectedValue(new NetworkError());

      useCartStore.getState().finishOrder('cart-account', ['line-a']);
      // A separate, empty cart; the ordered one is tried again later, also after a reload.
      expect(await useCartStore.getState().ensureCart()).toBe('cart-1');
      expect(cartApi.mergeCart).not.toHaveBeenCalled();
      expect(localStorage.getItem('cart-storage')).toContain('line-a');

      vi.mocked(cartApi.removeItem).mockImplementation(async (id, itemId) => {
        lines.set(
          id,
          lines.get(id)!.filter((line) => line !== itemId),
        );
      });
      expect(await useCartStore.getState().ensureCart()).toBe('cart-account');
      expect(lines.get('cart-account')).toEqual([]);
    });

    it('counts a cart the API no longer has as emptied', async () => {
      fakeServer();
      vi.mocked(cartApi.removeVoucher).mockRejectedValue(
        new ApiClientError('gone', 'NOT_FOUND', 404),
      );

      useCartStore.getState().finishOrder('cart-account', []);

      await vi.waitFor(() => expect(useCartStore.getState().orderedCarts).toEqual([]));
    });
  });
});
