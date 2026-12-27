import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import FlashSalesPage from '@/app/(storefront)/flash-sales/page';
import { FlashSaleSection } from '@/components/landing/flash-sale-section';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const mutate = vi.hoisted(() => vi.fn());
vi.mock('@/entities/cart/hooks', () => ({
  useAddToCartMutation: () => ({ mutate, mutateAsync: mutate, isPending: false }),
}));

const HOUR = 3600_000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();

const item = (overrides: Record<string, unknown> = {}) => ({
  id: 'item-1',
  productId: 'p1',
  title: 'Kursi Kayu',
  slug: 'kursi-kayu',
  originalPrice: 250000,
  salePrice: 200000,
  discountBps: 2000,
  stock: 4,
  stockLimit: 10,
  soldCount: 6,
  ...overrides,
});

const campaign = (overrides: Record<string, unknown> = {}) => ({
  id: 'sale-1',
  name: 'Promo Akhir Tahun',
  slug: 'akhir-tahun',
  status: 'ACTIVE',
  startsAt: at(-1),
  endsAt: at(30),
  items: [item()],
  ...overrides,
});

function serveCampaigns(campaigns: unknown[]) {
  server.use(http.get(apiPath('/flash-sales'), () => HttpResponse.json({ data: campaigns })));
}

beforeEach(() => mutate.mockReset());

describe('flash sales page', () => {
  it('shows the running sale with its real discount, prices, stock and time left', async () => {
    serveCampaigns([campaign()]);
    renderWithIntl(<FlashSalesPage />);

    expect(await screen.findByText('Promo Akhir Tahun')).toBeInTheDocument();
    expect(screen.getByText('Diskon hingga 20%, berakhir dalam')).toBeInTheDocument();
    // More than a day left: the countdown must not silently drop the days.
    expect(within(screen.getByRole('timer')).getByText('Hari')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kursi Kayu' })).toHaveAttribute(
      'href',
      '/products/kursi-kayu',
    );
    expect(screen.getByText('Rp 200.000')).toBeInTheDocument();
    expect(screen.getByText('Sisa 4 unit')).toBeInTheDocument();
  });

  it('buys at the sale price', async () => {
    serveCampaigns([campaign()]);
    server.use(
      http.get(apiPath('/products/kursi-kayu'), () =>
        HttpResponse.json({
          data: {
            id: 'p1',
            title: 'Kursi Kayu',
            slug: 'kursi-kayu',
            price: 250000,
            inStock: true,
            stock: 4,
            images: [],
            variants: [{ id: 'v1', sku: 'K-1', price: 250000, stock: 4, attributes: {} }],
          },
        }),
      ),
    );
    renderWithIntl(<FlashSalesPage />);

    await userEvent.click(await screen.findByRole('button', { name: 'Keranjang' }));

    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          productId: 'p1',
          campaignId: 'sale-1',
          price: { amount: 200000, currency: 'IDR' },
        }),
      ),
    );
  });

  it('announces the next sale and offers other products while none is running', async () => {
    serveCampaigns([
      campaign({ id: 'later', name: 'Nanti', startsAt: at(72), endsAt: at(80) }),
      campaign({ id: 'soon', name: 'Segera', startsAt: at(5), endsAt: at(8) }),
    ]);
    renderWithIntl(<FlashSalesPage />);

    expect(await screen.findByText('Belum ada flash sale saat ini')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Flash Sale Berikutnya' })).toBeInTheDocument();
    // The one that starts first, whatever order the API uses.
    expect(screen.getByText('Segera')).toBeInTheDocument();
    expect(screen.queryByText('Nanti')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lihat semua produk' })).toBeInTheDocument();
  });

  it('has no control that does nothing', async () => {
    serveCampaigns([campaign()]);
    renderWithIntl(<FlashSalesPage />);
    await screen.findByText('Promo Akhir Tahun');

    for (const name of [/Elektronik/, /Fesyen/, /Pengingat/]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    }
  });

  it('can be retried after an error', async () => {
    server.use(http.get(apiPath('/flash-sales'), () => new HttpResponse(null, { status: 500 })));
    renderWithIntl(<FlashSalesPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Gagal memuat flash sale.');
    serveCampaigns([campaign()]);
    await userEvent.click(screen.getByRole('button', { name: 'Coba Lagi' }));
    expect(await screen.findByText('Promo Akhir Tahun')).toBeInTheDocument();
  });
});

describe('flash sale on the home page', () => {
  it('stays away when no sale is running', async () => {
    const seen = vi.fn();
    server.use(
      http.get(apiPath('/flash-sales'), () => {
        seen();
        return HttpResponse.json({ data: null });
      }),
    );
    const { container } = renderWithIntl(<FlashSaleSection />);

    await waitFor(() => expect(seen).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
