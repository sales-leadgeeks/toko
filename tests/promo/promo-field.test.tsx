import { QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import { createQueryClient } from './utils';

import { useCartQuery } from '@/entities/cart/hooks';
import { PromoField } from '@/entities/promo/ui/PromoField';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const { toast, capturePosthogEvent, captureSentryException, addBreadcrumb } = vi.hoisted(() => ({
  toast: vi.fn(),
  capturePosthogEvent: vi.fn(),
  captureSentryException: vi.fn(),
  addBreadcrumb: vi.fn(),
}));

vi.mock('@/shared/ui/toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/shared/telemetry/posthog', () => ({ capturePosthogEvent }));
vi.mock('@/shared/telemetry/sentry', () => ({
  captureSentryException,
  getSentry: () => ({ addBreadcrumb }),
}));

const CART_ID = 'cart-voucher';

/** A cart endpoint that prices the voucher itself, as toko-api does. */
function serveCart(initial: { voucher: string | null; discount: number }) {
  const cart = { ...initial };
  const applied: string[] = [];
  server.use(
    http.get(apiPath(`/carts/${CART_ID}`), () =>
      HttpResponse.json({
        data: {
          id: CART_ID,
          anonId: null,
          voucher: cart.voucher,
          items: [],
          pricing: {
            subtotal: 200000,
            discount: cart.discount,
            tax: 0,
            shipping: 0,
            total: 200000 - cart.discount,
          },
          currency: 'IDR',
        },
      }),
    ),
    http.post(apiPath(`/carts/${CART_ID}/apply-voucher`), async ({ request }) => {
      const { code } = (await request.json()) as { code: string };
      applied.push(code);
      Object.assign(cart, { voucher: code, discount: 20000 });
      return HttpResponse.json({ data: { discount: 20000 } });
    }),
    http.delete(apiPath(`/carts/${CART_ID}/voucher`), () => {
      Object.assign(cart, { voucher: null, discount: 0 });
      return HttpResponse.json({ data: { voucher: null } });
    }),
  );
  return { applied };
}

function refuse(code: string, message: string, status = 400) {
  server.use(
    http.post(apiPath(`/carts/${CART_ID}/apply-voucher`), () =>
      HttpResponse.json({ error: { code, message } }, { status }),
    ),
  );
}

function CartPage() {
  const { data: cart } = useCartQuery(CART_ID);
  return cart ? <PromoField cartId={CART_ID} /> : null;
}

function renderCart(locale: 'id' | 'en' = 'id') {
  const user = userEvent.setup();
  renderWithIntl(
    <QueryClientProvider client={createQueryClient()}>
      <CartPage />
    </QueryClientProvider>,
    { locale },
  );
  return user;
}

async function apply(user: ReturnType<typeof userEvent.setup>, code: string) {
  await user.type(await screen.findByLabelText('Masukkan kode'), code);
  await user.click(screen.getByRole('button', { name: 'Terapkan' }));
}

beforeEach(() => vi.clearAllMocks());

describe('applying a voucher', () => {
  it('sends the code in upper case and shows the discount the server priced', async () => {
    const { applied } = serveCart({ voucher: null, discount: 0 });
    const user = renderCart();

    await apply(user, 'save10');

    expect(await screen.findByText('Kode SAVE10 aktif.')).toBeInTheDocument();
    expect(screen.getByText(/20\.000/)).toBeInTheDocument();
    expect(applied).toEqual(['SAVE10']);
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Kode promo diterapkan', variant: 'success' }),
    );
    expect(capturePosthogEvent).toHaveBeenCalledWith(
      'promo_apply',
      expect.objectContaining({ result: 'success', code: 'SAVE10', discount: 20000 }),
    );
    expect(addBreadcrumb).toHaveBeenCalledWith(expect.objectContaining({ message: 'promo_apply' }));
  });

  it.each([
    ['VOUCHER_INVALID', 'voucher tidak ditemukan', 'Kode promo tidak ditemukan. Periksa ejaannya.'],
    ['VOUCHER_NOT_APPLICABLE', 'any', 'Kode promo ini tidak berlaku untuk isi keranjang Anda.'],
    ['VOUCHER_USAGE_EXCEEDED', 'any', 'Kuota kode promo ini sudah habis atau sudah Anda pakai.'],
    ['BAD_REQUEST', 'voucher expired: invalid input', 'Kode promo ini sudah kedaluwarsa.'],
    [
      'BAD_REQUEST',
      'minimum spend not met: invalid input',
      'Total belanja belum mencapai minimum untuk kode promo ini.',
    ],
  ])('explains %s (%s) next to the field and keeps the code', async (code, message, text) => {
    serveCart({ voucher: null, discount: 0 });
    refuse(code, message);
    const user = renderCart();

    await apply(user, 'HEMAT');

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByLabelText('Masukkan kode')).toHaveValue('HEMAT');
    // A refusal is an expected answer, so it is neither a toast nor an error report.
    expect(toast).not.toHaveBeenCalled();
    expect(captureSentryException).not.toHaveBeenCalled();
    expect(capturePosthogEvent).toHaveBeenCalledWith(
      'promo_apply',
      expect.objectContaining({ result: 'error' }),
    );
  });

  it('reports a server failure', async () => {
    serveCart({ voucher: null, discount: 0 });
    refuse('INTERNAL', 'boom', 500);
    const user = renderCart();

    await apply(user, 'HEMAT');

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Gagal menerapkan kode promo', variant: 'destructive' }),
      ),
    );
    expect(captureSentryException).toHaveBeenCalled();
  });
});

describe('the voucher on the cart', () => {
  it('offers to remove a voucher that no longer gives a discount', async () => {
    serveCart({ voucher: 'LAMA', discount: 0 });
    const user = renderCart();

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Kode LAMA tidak memberi potongan untuk isi keranjang saat ini.',
    );
    await user.click(screen.getByRole('button', { name: 'Hapus kode' }));

    expect(await screen.findByLabelText('Masukkan kode')).toBeInTheDocument();
    expect(capturePosthogEvent).toHaveBeenCalledWith(
      'promo_remove',
      expect.objectContaining({ result: 'success' }),
    );
  });

  it('stays applied when removing it fails', async () => {
    serveCart({ voucher: 'SAVE10', discount: 20000 });
    server.use(
      http.delete(apiPath(`/carts/${CART_ID}/voucher`), () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'boom' } }, { status: 500 }),
      ),
    );
    const user = renderCart();

    await user.click(await screen.findByRole('button', { name: 'Hapus kode' }));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Gagal menghapus kode promo' }),
      ),
    );
    expect(screen.getByText('Kode SAVE10 aktif.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hapus kode' })).toBeEnabled();
  });
});
