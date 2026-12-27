import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import OrderTrackingPage from '@/app/(storefront)/order/tracking/[orderId]/page';
import { buildOrderDetail } from '@/mocks/factories/order';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const ORDER_ID = '17d45211-6b03-4918-965e-4bb1ada96128';

vi.mock('next/navigation', () => ({
  useParams: () => ({ orderId: ORDER_ID }),
  usePathname: () => '/order/tracking',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('next/dynamic', () => ({
  default: () =>
    function Map() {
      return <div data-testid="map" />;
    },
}));

function serve({ status, shipment }: { status: string; shipment?: Record<string, unknown> }) {
  const asked = vi.fn();
  server.use(
    http.get(apiPath(`/orders/${ORDER_ID}/shipment`), () => {
      asked();
      return shipment
        ? HttpResponse.json({ data: shipment })
        : HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'x' } }, { status: 404 });
    }),
    http.get(apiPath(`/orders/${ORDER_ID}`), () =>
      HttpResponse.json({
        data: {
          ...buildOrderDetail(ORDER_ID),
          orderNumber: 'ORD-20261227-003',
          status,
          ...(shipment ? { shipping: { courier: 'jne', service: '' } } : {}),
        },
      }),
    ),
  );
  return asked;
}

const shipment = {
  id: 'shipment-1',
  orderId: ORDER_ID,
  status: 'SHIPPED',
  courier: 'jne',
  trackingNumber: 'JNE0123456789',
  lastStatus: 'OUT_FOR_DELIVERY',
  lastEventAt: '2026-12-27T10:00:00Z',
  events: [
    {
      id: 'e1',
      status: 'PICKED',
      description: null,
      location: null,
      occurredAt: '2026-12-27T01:00:00Z',
    },
    {
      id: 'e2',
      status: 'OUT_FOR_DELIVERY',
      description: 'Kurir menuju alamat Anda.',
      location: 'Jakarta',
      occurredAt: '2026-12-27T10:00:00Z',
    },
  ],
};

describe('order tracking page', () => {
  it('shows the parcel in words, newest update first', async () => {
    serve({ status: 'shipped', shipment });
    renderWithIntl(<OrderTrackingPage />);

    expect(await screen.findByText('JNE0123456789')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Lacak Pengiriman' })).toBeInTheDocument();
    expect(screen.getByText('Pesanan ORD-20261227-003')).toBeInTheDocument();
    const updates = screen.getAllByRole('listitem').map((node) => node.textContent);
    expect(updates[0]).toContain('Sedang Diantar');
    expect(updates[1]).toContain('Diambil Kurir');
    expect(screen.queryByText(/OUT_FOR_DELIVERY|PICKED|null/)).not.toBeInTheDocument();
    expect(screen.getByTestId('map')).toBeInTheDocument();
  });

  it('survives a parcel without events, courier or tracking number', async () => {
    serve({
      status: 'shipped',
      shipment: { ...shipment, courier: null, trackingNumber: null, lastEventAt: null, events: [] },
    });
    renderWithIntl(<OrderTrackingPage />);

    expect(
      await screen.findByText('Kurir belum mengirim pembaruan perjalanan.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('map')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Salin nomor resi' })).not.toBeInTheDocument();
  });

  it('explains a shipped order without a parcel record and offers help', async () => {
    const asked = serve({ status: 'shipped' });
    renderWithIntl(<OrderTrackingPage />);

    expect(await screen.findByText(/belum menambahkan nomor resi/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Tanya Pusat Bantuan' }).getAttribute('href'),
    ).toContain(`/account/support?orderId=${ORDER_ID}`);
    // The order already says there is no parcel, so no request that would answer 404.
    expect(asked).not.toHaveBeenCalled();
  });

  it('says an unpaid order has not been shipped', async () => {
    serve({ status: 'pending_payment' });
    renderWithIntl(<OrderTrackingPage />, { locale: 'en' });
    expect(await screen.findByText(/has not been shipped yet/)).toBeInTheDocument();
  });
});
