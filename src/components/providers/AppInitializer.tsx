'use client';

import { useEffect, useRef } from 'react';

import { getAccessToken } from '@/lib/api/apiClient';
import { followOtherTabs, useCartStore } from '@/stores/cart-store';

export function AppInitializer() {
  const hasInitializedGuestCart = useRef(false);
  const anonId = useCartStore((state) => state.anonId);
  const initGuestCart = useCartStore((state) => state.initGuestCart);

  useEffect(() => followOtherTabs(), []);

  useEffect(() => {
    if (hasInitializedGuestCart.current) {
      return;
    }

    hasInitializedGuestCart.current = true;
    // A signed-in customer's cart must belong to the account, also one left from before.
    if (anonId && !getAccessToken()) {
      return;
    }

    void initGuestCart();
  }, [anonId, initGuestCart]);

  return null;
}
