import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';

import { CartView } from '@/components/cart-view';
import { RouteFocusHandler } from '@/shared/lib/useRouteFocus';

const routerMock = {
  prefetch: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
};

const navigationState = {
  pathname: '/cart',
  searchParams: '',
};

vi.mock('next/navigation', async () => {
  return {
    useRouter: () => routerMock,
    usePathname: () => navigationState.pathname,
    useSearchParams: () => ({
      toString: () => navigationState.searchParams,
    }),
  };
});

vi.mock('@/entities/cart/hooks', () => {
  const cartData = {
    id: 'cart-id',
    items: [
      {
        id: 'item-1',
        name: 'Demo Item',
        quantity: 1,
        price: { amount: 1000, currency: 'IDR' },
        maxQuantity: 5,
      },
    ],
    subtotal: { amount: 1000, currency: 'IDR' },
  };

  const mutationStub = {
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
    isPending: false,
    isItemInFlight: () => false,
    isProductInFlight: () => false,
    isGuardActive: () => false,
  };

  return {
    useCartQuery: () => ({ data: cartData, isLoading: false, isFetching: false }),
    useUpdateCartItemMutation: () => mutationStub,
    useRemoveCartItemMutation: () => mutationStub,
    // CartView renders the saved-for-later list, which adds items back.
    useAddToCartMutation: () => mutationStub,
  };
});

describe('checkout transitions', () => {
  beforeEach(() => {
    (globalThis as { React?: typeof React }).React = React;
    routerMock.prefetch.mockClear();
    navigationState.pathname = '/cart';
    navigationState.searchParams = '';
  });

  it('prefetches checkout route when CTA is focused', () => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });
    const { getByRole } = render(
      <QueryClientProvider client={queryClient}>
        <CartView />
      </QueryClientProvider>,
    );

    const cta = getByRole('link', { name: /lanjut ke pembayaran/i });
    fireEvent.focus(cta);

    expect(routerMock.prefetch).toHaveBeenCalledWith('/checkout');
  });

  it('scrolls to main content and focuses heading on route change', () => {
    vi.useFakeTimers();

    const main = document.createElement('main');
    main.id = 'main-content';
    const heading = document.createElement('h1');

    const scrollSpy = vi.fn();
    const focusSpy = vi.fn();

    (main.scrollIntoView as unknown) = scrollSpy;
    (heading.focus as unknown) = focusSpy;

    main.appendChild(heading);
    document.body.appendChild(main);

    const { rerender, unmount } = render(<RouteFocusHandler />);

    navigationState.pathname = '/checkout';
    rerender(<RouteFocusHandler />);

    act(() => {
      vi.runAllTimers();
    });

    expect(scrollSpy).toHaveBeenCalledWith({ block: 'start' });
    expect(focusSpy).toHaveBeenCalled();

    unmount();
    document.body.removeChild(main);
    vi.useRealTimers();
  });

  it('leaves the focus alone when only the query changes, e.g. after picking a filter', () => {
    vi.useFakeTimers();
    const main = document.createElement('main');
    main.id = 'main-content';
    main.scrollIntoView = vi.fn();
    const filter = document.createElement('button');
    main.append(document.createElement('h1'), filter);
    document.body.appendChild(main);
    navigationState.pathname = '/products';
    navigationState.searchParams = '';

    const { rerender, unmount } = render(<RouteFocusHandler />);
    act(() => {
      vi.runAllTimers();
    });
    filter.focus();

    navigationState.searchParams = 'categories=fashion';
    rerender(<RouteFocusHandler />);
    act(() => {
      vi.runAllTimers();
    });

    expect(filter).toHaveFocus();
    expect(main.scrollIntoView).not.toHaveBeenCalled();
    unmount();
    main.remove();
    vi.useRealTimers();
  });

  it('leads to a section that is still loading when the link names one', () => {
    vi.useFakeTimers();
    const main = document.createElement('main');
    main.id = 'main-content';
    main.scrollIntoView = vi.fn();
    main.append(document.createElement('h1'));
    document.body.appendChild(main);
    navigationState.pathname = '/account/orders';
    const { rerender, unmount } = render(<RouteFocusHandler />);

    window.history.replaceState(null, '', '/products/kaos#reviews');
    navigationState.pathname = '/products/kaos';
    rerender(<RouteFocusHandler />);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    const reviews = document.createElement('section');
    reviews.id = 'reviews';
    main.append(reviews);
    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(reviews).toHaveFocus();
    unmount();
    main.remove();
    window.history.replaceState(null, '', '/');
    vi.useRealTimers();
  });

  it('leaves the scroll position to the browser when the visitor goes back', () => {
    vi.useFakeTimers();
    const main = document.createElement('main');
    main.id = 'main-content';
    main.scrollIntoView = vi.fn();
    const heading = document.createElement('h1');
    main.append(heading);
    document.body.appendChild(main);
    window.history.replaceState(null, '', '/products/kaos');
    navigationState.pathname = '/products/kaos';
    const { rerender, unmount } = render(<RouteFocusHandler />);

    window.history.replaceState(null, '', '/products');
    window.dispatchEvent(new PopStateEvent('popstate'));
    navigationState.pathname = '/products';
    rerender(<RouteFocusHandler />);
    act(() => {
      vi.runAllTimers();
    });
    expect(heading).toHaveFocus();
    expect(main.scrollIntoView).not.toHaveBeenCalled();

    navigationState.pathname = '/cart';
    rerender(<RouteFocusHandler />);
    act(() => {
      vi.runAllTimers();
    });
    expect(main.scrollIntoView).toHaveBeenCalled();
    unmount();
    main.remove();
    window.history.replaceState(null, '', '/');
    vi.useRealTimers();
  });

  it('leaves the focus alone when a filter drops the language from the address', () => {
    vi.useFakeTimers();
    const main = document.createElement('main');
    main.id = 'main-content';
    main.scrollIntoView = vi.fn();
    main.append(document.createElement('h1'));
    document.body.appendChild(main);
    navigationState.pathname = '/en/products';
    const { rerender, unmount } = render(<RouteFocusHandler />);
    navigationState.pathname = '/products';
    rerender(<RouteFocusHandler />);
    act(() => {
      vi.runAllTimers();
    });
    expect(main.scrollIntoView).not.toHaveBeenCalled();
    unmount();
    main.remove();
    vi.useRealTimers();
  });
});
