import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import OrderConfirmationPage from '@/app/(storefront)/order/confirmation/[orderId]/page';

const { addMock, pushMock, toastMock } = vi.hoisted(() => ({
  addMock: vi.fn(),
  pushMock: vi.fn(),
  toastMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ orderId: 'order-1' }),
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));
// Loads on its own time and needs more providers than this page test gives it.
vi.mock('@/components/lazy-components', () => ({
  LazyPushNotificationBanner: () => null,
  LazyWrapper: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/entities/payment/ui/RefundDueNotice', () => ({ RefundDueNotice: () => null }));
vi.mock('@/entities/cart/hooks', () => ({
  useAddToCartMutation: () => ({ mutateAsync: addMock }),
}));
vi.mock('@/stores/cart-store', () => ({
  useCartStore: { getState: () => ({ ensureCart: async () => 'cart-1' }) },
}));
vi.mock('@/components/line-item-variant', () => ({ LineItemVariant: () => null }));
vi.mock('@/shared/ui/toast', () => ({ useToast: () => ({ toast: toastMock }) }));
vi.mock('@/entities/orders/api/hooks', () => ({
  useCancelOrderMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useOrderQuery: () => ({
    data: {
      id: 'order-1',
      orderNumber: 'ORD-1',
      status: 'delivered',
      currency: 'IDR',
      createdAt: '2026-06-30T15:30:00Z',
      items: ['Kaos', 'Topi', 'Tas'].map((title, index) => ({
        id: `line-${index}`,
        productId: `p-${index}`,
        productTitle: title,
        productSlug: title.toLowerCase(),
        qty: 1,
        unitPrice: 1000,
        subtotal: 1000,
      })),
      pricing: { total: 3000, subtotal: 3000, shipping: 0 },
    },
    isLoading: false,
    error: null,
  }),
}));

const added = () => addMock.mock.calls.map(([line]) => line.name);

describe('ordering again', () => {
  beforeEach(() => {
    addMock.mockReset();
    pushMock.mockReset();
    toastMock.mockReset();
  });

  it('adds what can be added and names what cannot', async () => {
    addMock.mockImplementation(async ({ name }: { name: string }) => {
      if (name === 'Topi') throw new Error('out of stock');
    });
    render(<OrderConfirmationPage />);

    await userEvent.click(screen.getByRole('button', { name: 'Beli lagi' }));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/cart'));
    expect(added()).toEqual(['Kaos', 'Topi', 'Tas']);
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({
        description: 'Sebagian produk belum bisa ditambahkan: Topi.',
      }),
    );
  });

  it('stays on the order when nothing could be added', async () => {
    addMock.mockRejectedValue(new Error('offline'));
    render(<OrderConfirmationPage />);

    await userEvent.click(screen.getByRole('button', { name: 'Beli lagi' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Gagal menambahkan ulang produk ke keranjang.',
    );
    expect(pushMock).not.toHaveBeenCalled();
  });
});
