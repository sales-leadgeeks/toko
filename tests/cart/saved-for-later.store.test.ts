import { beforeEach, describe, expect, it } from 'vitest';

import {
  selectIsSaved,
  useSavedForLaterStore,
  type SavedItem,
} from '@/stores/saved-for-later-store';

function item(overrides: Partial<SavedItem> = {}): SavedItem {
  return {
    productId: 'p1',
    name: 'Kaos Hitam Polos',
    quantity: 2,
    price: { amount: 100000, currency: 'IDR' },
    image: null,
    ...overrides,
  };
}

describe('saved for later store', () => {
  beforeEach(() => {
    useSavedForLaterStore.setState({ items: [] });
  });

  it('saves an item', () => {
    useSavedForLaterStore.getState().save(item());

    expect(useSavedForLaterStore.getState().items).toHaveLength(1);
    expect(useSavedForLaterStore.getState().items[0]).toMatchObject({
      productId: 'p1',
      quantity: 2,
    });
  });

  it('puts the most recently saved item first', () => {
    useSavedForLaterStore.getState().save(item({ productId: 'p1' }));
    useSavedForLaterStore.getState().save(item({ productId: 'p2' }));

    expect(useSavedForLaterStore.getState().items.map((i) => i.productId)).toEqual(['p2', 'p1']);
  });

  it('adds the quantities of a product that is saved twice', () => {
    useSavedForLaterStore.getState().save(item({ productId: 'p1', quantity: 1 }));
    useSavedForLaterStore.getState().save(item({ productId: 'p1', quantity: 5 }));

    const { items } = useSavedForLaterStore.getState();
    expect(items).toHaveLength(1);
    expect(items[0]!.quantity).toBe(6);
  });

  it('keeps variants of one product apart', () => {
    const { save, remove } = useSavedForLaterStore.getState();
    save(item({ variantId: 'size-m' }));
    save(item({ variantId: 'size-l' }));
    expect(useSavedForLaterStore.getState().items).toHaveLength(2);

    remove({ productId: 'p1', variantId: 'size-l' });
    expect(useSavedForLaterStore.getState().items.map((i) => i.variantId)).toEqual(['size-m']);
  });

  it('removes a saved item', () => {
    useSavedForLaterStore.getState().save(item({ productId: 'p1' }));
    useSavedForLaterStore.getState().save(item({ productId: 'p2' }));
    useSavedForLaterStore.getState().remove({ productId: 'p1' });

    expect(useSavedForLaterStore.getState().items.map((i) => i.productId)).toEqual(['p2']);
  });

  it('clears everything', () => {
    useSavedForLaterStore.getState().save(item({ productId: 'p1' }));
    useSavedForLaterStore.getState().save(item({ productId: 'p2' }));
    useSavedForLaterStore.getState().clear();

    expect(useSavedForLaterStore.getState().items).toEqual([]);
  });

  it('reports whether a product is parked', () => {
    useSavedForLaterStore.getState().save(item({ productId: 'p1' }));

    expect(selectIsSaved('p1')(useSavedForLaterStore.getState())).toBe(true);
    expect(selectIsSaved('p2')(useSavedForLaterStore.getState())).toBe(false);
  });

  it('keeps two variants of one product apart', () => {
    const { save, remove } = useSavedForLaterStore.getState();
    save(item({ variantId: 'size-m' }));
    save(item({ variantId: 'size-l' }));
    expect(useSavedForLaterStore.getState().items).toHaveLength(2);

    remove({ productId: 'p1', variantId: 'size-m' });
    expect(useSavedForLaterStore.getState().items.map((i) => i.variantId)).toEqual(['size-l']);
  });

  it('keeps what another tab parked meanwhile', () => {
    useSavedForLaterStore.getState().save(item({ productId: 'mine' }));
    // The other tab has its own copy of the store and writes the shared list.
    const stored = JSON.parse(localStorage.getItem('saved-for-later-storage')!);
    stored.state.items.unshift(item({ productId: 'theirs' }));
    localStorage.setItem('saved-for-later-storage', JSON.stringify(stored));

    useSavedForLaterStore.getState().remove(item({ productId: 'mine' }));

    const list = JSON.parse(localStorage.getItem('saved-for-later-storage')!).state.items;
    expect(list).toMatchObject([{ productId: 'theirs' }]);
    expect(useSavedForLaterStore.getState().items).toHaveLength(1);
  });

  it('keeps what another tab parked while an item is on its way to the cart', () => {
    useSavedForLaterStore.getState().save(item({ productId: 'mine' }));
    const stored = JSON.parse(localStorage.getItem('saved-for-later-storage')!);
    stored.state.items.unshift(item({ productId: 'theirs' }));
    localStorage.setItem('saved-for-later-storage', JSON.stringify(stored));

    useSavedForLaterStore.getState().setMoving(item({ productId: 'mine' }), true);

    const list = JSON.parse(localStorage.getItem('saved-for-later-storage')!).state.items;
    expect(list).toMatchObject([{ productId: 'theirs' }, { productId: 'mine' }]);
  });
});
