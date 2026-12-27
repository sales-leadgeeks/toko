import type { QueryClient } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../../utils/renderWithIntl';

import SupportPage from '@/app/(storefront)/account/support/page';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const nav = vi.hoisted(() => ({ query: '' }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/account/support',
  useSearchParams: () => new URLSearchParams(nav.query),
}));
vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
    user: { id: 'mock-user-001', email: 'demo@toko.test', name: 'Toko Demo' },
  }),
}));

const ORDER_ID = '17d45211-6b03-4918-965e-4bb1ada96128';

beforeEach(() => {
  nav.query = '';
  server.use(
    http.get(apiPath('/orders'), () =>
      HttpResponse.json({
        data: [
          {
            id: ORDER_ID,
            orderNumber: 'ORD-20261227-003',
            status: 'shipped',
            total: 1000,
            currency: 'IDR',
            itemCount: 1,
            createdAt: '2026-12-27T00:00:00Z',
          },
        ],
        pagination: { page: 1, perPage: 100, totalItems: 1 },
      }),
    ),
  );
});

describe('SupportPage', () => {
  it('shows the conversation with the support team', async () => {
    renderWithIntl(<SupportPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Pusat Bantuan' })).toBeInTheDocument();
    expect(await screen.findByText('Contoh tiket dukungan')).toBeInTheDocument();
    expect(await screen.findByText('Tim dukungan')).toBeInTheDocument();
    expect(screen.getByText(/Pesanan sedang diproses/)).toBeInTheDocument();
  });

  it('shows words and order numbers instead of status codes and ids', async () => {
    server.use(
      http.get(apiPath('/support/tickets'), () =>
        HttpResponse.json({
          data: [
            {
              id: 'ticket-1',
              subject: 'Belum sampai',
              status: 'PENDING_AGENT',
              priority: 'NORMAL',
              orderId: ORDER_ID,
              createdAt: '2026-12-27T00:00:00Z',
              updatedAt: '2026-12-27T00:00:00Z',
            },
          ],
        }),
      ),
    );
    renderWithIntl(<SupportPage />);

    const ticket = await screen.findByTestId('support-ticket');
    expect(ticket).toHaveTextContent('Menunggu tim kami');
    await waitFor(() => expect(ticket).toHaveTextContent('Pesanan ORD-20261227-003'));
    expect(ticket).not.toHaveTextContent('PENDING_AGENT');
    expect(ticket).not.toHaveTextContent(ORDER_ID);
  });

  it('opens with the order from an order page and sends its id', async () => {
    nav.query = `orderId=${ORDER_ID}&subject=Pengiriman pesanan`;
    const sent: unknown[] = [];
    server.use(
      http.post(apiPath('/support/tickets'), async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ data: { id: 't', status: 'OPEN' } }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderWithIntl(<SupportPage />);

    expect(screen.getByLabelText('Judul')).toHaveValue('Pengiriman pesanan');
    await waitFor(() =>
      expect(screen.getByLabelText('Pesanan terkait (opsional)')).toHaveValue(ORDER_ID),
    );
    await user.type(screen.getByLabelText('Ceritakan kendala Anda'), 'Paket belum sampai');
    await user.click(screen.getByRole('button', { name: 'Buat tiket' }));

    expect(await screen.findByText(/Tiket terkirim/)).toBeInTheDocument();
    expect(sent).toEqual([
      { subject: 'Pengiriman pesanan', message: 'Paket belum sampai', orderId: ORDER_ID },
    ]);
  });

  it('still sends the order it was opened for when the orders cannot be loaded', async () => {
    nav.query = `orderId=${ORDER_ID}&subject=Pengiriman pesanan`;
    const sent: unknown[] = [];
    const failure = () =>
      HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 });
    server.use(
      http.get(apiPath('/orders'), failure),
      http.get(apiPath('/orders/:orderId'), failure),
      http.post(apiPath('/support/tickets'), async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ data: { id: 't', status: 'OPEN' } }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderWithIntl(<SupportPage />);

    await user.type(screen.getByLabelText('Ceritakan kendala Anda'), 'Paket belum sampai');
    await user.click(screen.getByRole('button', { name: 'Buat tiket' }));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ orderId: ORDER_ID });
  });

  it('keeps the reply when it could not be sent', async () => {
    server.use(
      http.post(apiPath('/support/tickets/:id/messages'), () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
    );
    const user = userEvent.setup();
    renderWithIntl(<SupportPage />);

    const reply = await screen.findByLabelText('Tulis balasan');
    await user.type(reply, 'Masih menunggu');
    await user.click(within(reply.closest('form')!).getByRole('button', { name: 'Kirim' }));

    expect(await screen.findByText('Balasan belum terkirim. Silakan coba lagi.')).toBeVisible();
    expect(reply).toHaveValue('Masih menunggu');
  });

  it('keeps the reply that is being written when a refresh fails', async () => {
    const user = userEvent.setup();
    let client: QueryClient | undefined;
    renderWithIntl(<SupportPage />, { prepare: (queryClient) => (client = queryClient) });
    const reply = await screen.findByLabelText('Tulis balasan');
    await user.type(reply, 'Terima kasih');

    server.use(
      http.get(apiPath('/support/tickets'), () => HttpResponse.error()),
      http.get(apiPath('/support/tickets/:id/messages'), () => HttpResponse.error()),
    );
    await act(async () => {
      await client!.refetchQueries();
    });

    expect(screen.getByLabelText('Tulis balasan')).toHaveValue('Terima kasih');
  });

  it('keeps the reply when the ticket is folded and opened again', async () => {
    const user = userEvent.setup();
    renderWithIntl(<SupportPage />);
    await user.type(await screen.findByLabelText('Tulis balasan'), 'Sebentar');
    const ticket = screen.getByTestId('support-ticket') as HTMLDetailsElement;
    const toggle = (open: boolean) =>
      act(async () => {
        ticket.open = open;
        ticket.dispatchEvent(new Event('toggle'));
      });

    await toggle(false);
    await waitFor(() => expect(screen.queryByLabelText('Tulis balasan')).not.toBeInTheDocument());
    await toggle(true);
    expect(await screen.findByLabelText('Tulis balasan')).toHaveValue('Sebentar');
  });

  it('empties the box when the answer arrives after the ticket was folded', async () => {
    const user = userEvent.setup();
    let answer = () => {};
    const isAnswered = new Promise<void>((resolve) => (answer = resolve));
    server.use(
      http.post(apiPath('/support/tickets/:id/messages'), async () => {
        await isAnswered;
        return HttpResponse.json({ data: { id: 'm9' } }, { status: 201 });
      }),
    );
    renderWithIntl(<SupportPage />);
    await user.type(await screen.findByLabelText('Tulis balasan'), 'Terkirim');
    await user.click(screen.getByRole('button', { name: 'Kirim' }));
    const ticket = screen.getByTestId('support-ticket') as HTMLDetailsElement;
    const toggle = (open: boolean) =>
      act(async () => {
        ticket.open = open;
        ticket.dispatchEvent(new Event('toggle'));
      });

    await toggle(false);
    answer();
    await toggle(true);
    await waitFor(() => expect(screen.getByLabelText('Tulis balasan')).toHaveValue(''));
  });
});
