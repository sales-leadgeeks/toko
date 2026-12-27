import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pushMock = vi.fn();
const replaceMock = vi.fn();
let currentOrderId = 'order-123';

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof import('next/navigation')>('next/navigation');
  return {
    ...actual,
    useRouter: () => ({
      push: pushMock,
      replace: replaceMock,
    }),
    useSearchParams: () => new URLSearchParams(currentOrderId ? `orderId=${currentOrderId}` : ''),
  };
});

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

const mockDraft = {
  cartId: 'order-123',
  address: {
    fullName: 'Jane Doe',
    phone: '08123456789',
    province: 'DKI Jakarta',
    city: 'Jakarta Selatan',
    district: 'Kebayoran Baru',
    postalCode: '12120',
    detail: 'Jl. Senopati No. 12',
  },
  shippingOption: {
    id: 'reg',
    courier: 'JNE',
    service: 'REG',
    etd: '2-3 Hari',
    cost: 15000,
  },
  totals: {
    subtotal: 200000,
    discount: 0,
    tax: 22000,
    shipping: 15000,
    total: 237000,
  },
};

beforeEach(() => {
  pushMock.mockClear();
  replaceMock.mockClear();
  currentOrderId = 'order-123';
  (globalThis as { React?: typeof React }).React = React;
  window.sessionStorage.clear();
  window.localStorage.clear();
  window.sessionStorage.setItem(`checkout:orderDraft:${currentOrderId}`, JSON.stringify(mockDraft));
  window.sessionStorage.setItem('checkout:orderDraft:latest', currentOrderId);
});

import CheckoutReviewPage from '@/app/(storefront)/checkout/review/page';
import { buildOrderDetail } from '@/mocks/factories/order';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

function serveOrder(status: string, overrides: object = {}) {
  server.use(
    http.get(apiPath('/orders/:orderId'), ({ params }) =>
      HttpResponse.json({
        data: {
          ...buildOrderDetail(String(params.orderId)),
          orderNumber: 'ORD-123',
          status,
          ...overrides,
        },
      }),
    ),
  );
}

describe('CheckoutReviewPage', () => {
  beforeEach(() => serveOrder('pending_payment'));

  it('shows what the order costs, not what the draft said', async () => {
    render(
      <QueryClientProvider client={createQueryClient()}>
        <CheckoutReviewPage />
      </QueryClientProvider>,
    );

    // The order was priced at 100.000; the draft saved in this tab says 237.000.
    expect((await screen.findAllByText('Rp 100.000')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Rp 237.000')).not.toBeInTheDocument();
  });

  it('notices the payment made in another tab, without being asked', async () => {
    const user = userEvent.setup();
    let isPaid = false;
    server.use(
      http.post(apiPath('/payments/intent'), () => {
        // The shopper pays right after the payment page opens.
        isPaid = true;
        return HttpResponse.json({
          data: { provider: 'midtrans', token: 't', redirectUrl: 'https://mock.pay/redirect/1' },
        });
      }),
      http.get(apiPath('/payments/:orderId/status'), () =>
        HttpResponse.json({ data: { status: isPaid ? 'PAID' : 'EXPIRED' } }),
      ),
    );
    render(
      <QueryClientProvider client={createQueryClient()}>
        <CheckoutReviewPage />
      </QueryClientProvider>,
    );
    // The payment made at checkout has expired; that must not end the new attempt.
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /bayar sekarang/i }));

    await waitFor(() =>
      expect(pushMock).toHaveBeenCalledWith(`/checkout/success?orderId=${currentOrderId}`),
    );
  });

  it('checks again when asked to after a failed check', async () => {
    const user = userEvent.setup();
    let status = 'FAILED';
    server.use(
      http.get(apiPath('/payments/:orderId/status'), () => HttpResponse.json({ data: { status } })),
    );
    render(
      <QueryClientProvider client={createQueryClient()}>
        <CheckoutReviewPage />
      </QueryClientProvider>,
    );
    await screen.findByRole('alert');

    status = 'PAID';
    await user.click(screen.getByRole('button', { name: 'Coba Lagi' }));

    await waitFor(() =>
      expect(pushMock).toHaveBeenCalledWith(`/checkout/success?orderId=${currentOrderId}`),
    );
  });

  it('creates a payment intent and redirects after successful status update', async () => {
    const user = userEvent.setup();
    let isPaid = false;
    server.use(
      http.get(apiPath('/payments/:orderId/status'), () =>
        HttpResponse.json({ data: { status: isPaid ? 'PAID' : 'PENDING' } }),
      ),
    );
    const queryClient = createQueryClient();

    function Wrapper({ children }: { children: React.ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    }

    render(<CheckoutReviewPage />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByText(/Tinjau Pesanan/i)).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText(/Status saat ini:/i)).toHaveTextContent('menunggu pembayaran');
    });

    await user.click(screen.getByRole('button', { name: /bayar sekarang/i }));

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /lanjut ke pembayaran/i })).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /buka pembayaran/i })).toBeInTheDocument();

    // The provider's token means nothing to a shopper.
    expect(screen.queryByText(/mock-token-123/i)).not.toBeInTheDocument();

    isPaid = true;
    await user.click(screen.getByRole('button', { name: /saya sudah membayar/i }));

    await waitFor(
      () => {
        expect(pushMock).toHaveBeenCalledWith(`/checkout/success?orderId=${currentOrderId}`);
      },
      { timeout: 10000 },
    );
  }, 15000);
  // The order says "paid" in all these cases; only the payment knows whether money is still owed.
  it.each([
    ['REFUND_PENDING', /Dana akan dikembalikan/],
    ['PARTIALLY_REFUNDED', /sudah ditutup/],
  ])('tells the customer of a closed, paid order about %s', async (paymentStatus, text) => {
    serveOrder('cancelled', { payment: { status: 'paid', method: 'bank_transfer' } });
    server.use(
      http.get(apiPath('/payments/:orderId/status'), () =>
        HttpResponse.json({ data: { status: paymentStatus } }),
      ),
    );
    const queryClient = createQueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <CheckoutReviewPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('shows the refund notice and stops polling when the status is REFUND_PENDING', async () => {
    let statusCalls = 0;
    server.use(
      http.get(apiPath('/payments/:orderId/status'), () => {
        statusCalls += 1;
        return HttpResponse.json({ data: { status: 'REFUND_PENDING' } });
      }),
    );
    const queryClient = createQueryClient();

    function Wrapper({ children }: { children: React.ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    }

    render(<CheckoutReviewPage />, { wrapper: Wrapper });

    expect(
      await screen.findByText(
        'Pembayaran Anda sudah kami terima, tetapi pesanan ini tidak dapat diproses lagi. Dana akan dikembalikan.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/dibatalkan/)).toBeNull();
    expect(screen.queryByText(/Pembayaran Berhasil/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Silakan coba lagi/i)).not.toBeInTheDocument();
    expect(pushMock).not.toHaveBeenCalled();

    const callsAtNotice = statusCalls;
    expect(callsAtNotice).toBe(1);
    // Longer than the 4 s polling interval.
    await new Promise((resolve) => setTimeout(resolve, 4500));
    expect(statusCalls).toBe(callsAtNotice);
  }, 15000);

  it('shows an inline message with a link to the order when the intent answers 409 RESERVATION_EXPIRED', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(apiPath('/payments/intent'), () =>
        HttpResponse.json(
          { error: { code: 'RESERVATION_EXPIRED', message: 'stock reservation expired' } },
          { status: 409 },
        ),
      ),
    );
    const queryClient = createQueryClient();

    function Wrapper({ children }: { children: React.ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    }

    render(<CheckoutReviewPage />, { wrapper: Wrapper });

    await user.click(await screen.findByRole('button', { name: /bayar sekarang/i }));

    const alert = await screen.findByText(/^Stok untuk pesanan ini tidak lagi dicadangkan/);
    expect(alert).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Buka pesanan' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/order\/confirmation\/.+/),
    );
    expect(
      screen.queryByRole('button', { name: /coba lagi|retry|ulangi/i }),
    ).not.toBeInTheDocument();
  });

  it('keeps the intent panel when a second click is answered 409 IDEMPOTENT_REPLAY', async () => {
    const user = userEvent.setup();
    let calls = 0;
    server.use(
      http.post(apiPath('/payments/intent'), () => {
        calls += 1;
        if (calls === 1) {
          return HttpResponse.json({
            data: {
              provider: 'midtrans',
              token: 'first-intent-token',
              redirectUrl: 'https://mock.pay/redirect/first',
              expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
            },
          });
        }
        return HttpResponse.json(
          { error: { code: 'IDEMPOTENT_REPLAY', message: 'replay' } },
          { status: 409 },
        );
      }),
    );
    const queryClient = createQueryClient();

    function Wrapper({ children }: { children: React.ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    }

    render(<CheckoutReviewPage />, { wrapper: Wrapper });

    const payButton = await screen.findByRole('button', { name: /bayar sekarang/i });
    await user.click(payButton);
    const continueLink = { name: /lanjut ke pembayaran/i };
    expect(await screen.findByRole('link', continueLink)).toHaveAttribute(
      'href',
      'https://mock.pay/redirect/first',
    );

    await user.click(screen.getByRole('button', { name: /bayar sekarang/i }));
    await waitFor(() => {
      expect(calls).toBe(2);
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /bayar sekarang/i })).toBeEnabled();
    });

    expect(screen.getByRole('link', continueLink)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /lanjut ke pembayaran/i })).toBeInTheDocument();
  });
});

describe('CheckoutReviewPage without a saved draft', () => {
  beforeEach(() => {
    // "Pay again" from the order page, or another tab: only the order itself is known.
    window.sessionStorage.clear();
  });

  function renderPage() {
    const queryClient = createQueryClient();
    return render(
      <QueryClientProvider client={queryClient}>
        <CheckoutReviewPage />
      </QueryClientProvider>,
    );
  }

  it('lets the shopper pay an order that is still waiting for payment', async () => {
    serveOrder('pending_payment');
    renderPage();

    expect(await screen.findByText('Pesanan ORD-123')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /bayar sekarang/i })).toBeEnabled();
  });

  it('offers no payment for an expired order', async () => {
    serveOrder('expired');
    renderPage();

    expect(
      await screen.findByText('Pesanan ini sudah ditutup dan tidak bisa dibayar lagi.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /bayar sekarang/i })).not.toBeInTheDocument();
  });
});
