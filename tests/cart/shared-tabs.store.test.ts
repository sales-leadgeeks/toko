import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Two tabs: two copies of the store with one localStorage and one API. The API is like the Go one: a
 * merge copies the lines of a cart into the account's cart and leaves them where they were, so
 * merging the same cart twice brings back whatever was ordered or removed in between.
 */
const api = vi.hoisted(() => ({
  lines: new Map<string, string[]>(),
  calls: [] as string[],
  created: 0,
}));

vi.mock('@/lib/api/services', () => ({
  cartApi: {
    createCart: async () => {
      api.created += 1;
      const cartId = `cart-${api.created}`;
      api.calls.push('create');
      api.lines.set(cartId, []);
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { cartId, anonId: `anon-${api.created}` };
    },
    mergeCart: async ({ cartId }: { cartId: string }) => {
      api.calls.push(`merge:${cartId}`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      const merged = [...api.lines.get('cart-account')!, ...api.lines.get(cartId)!];
      api.lines.set('cart-account', [...new Set(merged)]);
      return { cartId: 'cart-account' };
    },
    removeItem: async (cartId: string, itemId: string) => {
      api.lines.set(
        cartId,
        api.lines.get(cartId)!.filter((line) => line !== itemId),
      );
    },
    removeVoucher: async () => undefined,
  },
}));

async function openTab() {
  vi.resetModules();
  const { followOtherTabs, useCartStore } = await import('@/stores/cart-store');
  const stop = followOtherTabs();
  tabs.push(stop);
  return {
    cart: () => {
      const { cartId, anonId } = useCartStore.getState();
      return { cartId, anonId };
    },
    ...useCartStore.getState(),
  };
}
const tabs: Array<() => void> = [];

const signIn = () => localStorage.setItem('accessToken', 'token');
/** What a browser does in the other tabs after a write; jsdom has only one window. */
const tellOtherTabs = () =>
  window.dispatchEvent(new StorageEvent('storage', { key: 'cart-storage', newValue: 'changed' }));

/** Grants a lock to one holder at a time, as every supported browser does. */
function installLocks() {
  let last: Promise<unknown> = Promise.resolve();
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: (_name: string, task: () => Promise<unknown>) => {
        const run = last.then(task);
        last = run.catch(() => undefined);
        return run;
      },
    },
  });
}

describe('the cart in several tabs', () => {
  beforeEach(() => {
    localStorage.clear();
    api.lines = new Map([['cart-account', []]]);
    api.calls = [];
    api.created = 0;
    installLocks();
  });

  afterEach(() => {
    tabs.splice(0).forEach((stop) => stop());
    delete (navigator as { locks?: unknown }).locks;
  });

  it('is one guest cart, also when the tabs open at the same time', async () => {
    const [first, second] = [await openTab(), await openTab()];

    expect(await Promise.all([first.ensureCart(), second.ensureCart()])).toEqual([
      'cart-1',
      'cart-1',
    ]);
    expect(api.calls).toEqual(['create']);
  });

  it('never brings back what was ordered in another tab', async () => {
    const first = await openTab();
    await first.ensureCart();
    const second = await openTab();
    api.lines.set('cart-1', ['line-a']);

    signIn();
    await first.mergeGuestCart();
    first.finishOrder('cart-account', ['line-a']);
    await vi.waitFor(() => expect(api.lines.get('cart-account')).toEqual([]));

    // Without the storage event: a tab in the background may act before it hears of the change.
    expect(await second.ensureCart()).toBe('cart-account');
    expect(api.calls.filter((call) => call === 'merge:cart-1')).toHaveLength(1);
    expect(api.lines.get('cart-account')).toEqual([]);
  });

  it('never brings back what was removed in another tab', async () => {
    const first = await openTab();
    await first.ensureCart();
    const second = await openTab();
    api.lines.set('cart-1', ['line-a', 'line-b']);
    signIn();
    await first.mergeGuestCart();
    api.lines.set('cart-account', ['line-b']);

    await second.ensureCart();

    expect(api.lines.get('cart-account')).toEqual(['line-b']);
  });

  it('is merged once when both tabs notice the sign-in together', async () => {
    const first = await openTab();
    await first.ensureCart();
    const second = await openTab();
    signIn();

    await Promise.all([first.mergeGuestCart(), second.mergeGuestCart()]);

    expect(api.calls).toEqual(['create', 'merge:cart-1']);
    expect(second.cart()).toEqual({ cartId: 'cart-account', anonId: null });
  });

  it('is shown at once in a tab that only watches', async () => {
    const first = await openTab();
    await first.ensureCart();
    const second = await openTab();
    signIn();
    await first.mergeGuestCart();

    tellOtherTabs();

    expect(second.cart()).toEqual({ cartId: 'cart-account', anonId: null });
  });

  it('is up to date again on a page restored with the back button', async () => {
    const first = await openTab();
    await first.ensureCart();
    const second = await openTab();
    signIn();
    await first.mergeGuestCart();

    window.dispatchEvent(new Event('pageshow'));

    expect(second.cart().cartId).toBe('cart-account');
  });

  it('keeps an order of one tab that another tab still has to clean up', async () => {
    signIn();
    const first = await openTab();
    const second = await openTab();
    await first.ensureCart();
    await second.ensureCart();
    api.lines.set('cart-account', ['line-a']);

    first.finishOrder('cart-account', ['line-a']);
    // Writes the state of the second tab, which has not heard of the order.
    second.setCartId('cart-account');

    expect(await second.ensureCart()).toBe('cart-account');
    expect(api.lines.get('cart-account')).toEqual([]);
  });
});
