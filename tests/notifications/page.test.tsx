import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import NotificationsPage from '@/app/(storefront)/account/notifications/page';
import { useNotifications } from '@/entities/notifications/hooks';
import { setAccessToken } from '@/lib/api/apiClient';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const { auth, push } = vi.hoisted(() => ({
  auth: { isAuthenticated: true, isLoading: false, user: { id: 'u1' } },
  push: vi.fn(),
}));
vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => auth,
  useOptionalAuth: () => auth,
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/account/notifications',
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
}));

let unread: Set<number>;

function serve(total: number) {
  unread = new Set(total ? [1, 2] : []);
  server.use(
    http.get(apiPath('/notifications'), ({ request }) => {
      const params = new URL(request.url).searchParams;
      const page = Number(params.get('page'));
      const limit = Number(params.get('limit'));
      const start = (page - 1) * limit;
      return HttpResponse.json({
        data: Array.from({ length: Math.max(0, Math.min(limit, total - start)) }, (_, i) => {
          const id = start + i + 1;
          return {
            id: `n${id}`,
            type: 'order_shipped',
            title: `Pesanan ${id} dikirim`,
            body: 'Paket dalam perjalanan.',
            data: { orderId: `o${id}` },
            read: !unread.has(id),
            readAt: unread.has(id) ? null : '2026-12-27T09:00:00Z',
            createdAt: '2026-12-27T08:00:00Z',
          };
        }),
        pagination: { page, perPage: limit, totalItems: total },
      });
    }),
    http.post(apiPath('/notifications/read-all'), () => {
      unread.clear();
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(apiPath('/notifications/:id/read'), ({ params }) => {
      unread.delete(Number(String(params.id).slice(1)));
      return HttpResponse.json({ read: true });
    }),
  );
}

beforeEach(() => {
  Object.assign(auth, { isAuthenticated: true, isLoading: false });
  push.mockReset();
  setAccessToken('token');
});

describe('notifications page', () => {
  it('does not reuse the shorter list of the bell', async () => {
    serve(12);
    function Both() {
      useNotifications(1, 5);
      return <NotificationsPage />;
    }
    renderWithIntl(<Both />);
    expect(await screen.findByText('Pesanan 12 dikirim')).toBeInTheDocument();
  });

  it('opens the order and marks its notification as read', async () => {
    const user = userEvent.setup();
    serve(3);
    renderWithIntl(<NotificationsPage />);

    await user.click(await screen.findByRole('button', { name: /Pesanan 1 dikirim/ }));
    expect(push).toHaveBeenCalledWith('/account/orders/o1');
    await waitFor(() => expect([...unread]).toEqual([2]));
  });

  it('marks everything as read, after which the button is gone', async () => {
    const user = userEvent.setup();
    serve(3);
    renderWithIntl(<NotificationsPage />);

    await user.click(await screen.findByRole('button', { name: 'Tandai semua dibaca' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Tandai semua dibaca' })).not.toBeInTheDocument(),
    );
    expect(unread.size).toBe(0);
  });

  it('pages through older notifications', async () => {
    const user = userEvent.setup();
    serve(21);
    renderWithIntl(<NotificationsPage />);

    expect(await screen.findByText('Halaman 1 dari 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sebelumnya' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Berikutnya' }));
    expect(await screen.findByText('Pesanan 21 dikirim')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Berikutnya' })).toBeDisabled();
  });

  it('explains an empty list, a failure and a missing sign-in', async () => {
    serve(0);
    const { unmount } = renderWithIntl(<NotificationsPage />);
    expect(await screen.findByText('Belum ada notifikasi')).toBeInTheDocument();
    unmount();

    server.use(http.get(apiPath('/notifications'), () => HttpResponse.json({}, { status: 500 })));
    const failed = renderWithIntl(<NotificationsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Notifikasi belum bisa dimuat.');
    failed.unmount();

    auth.isAuthenticated = false;
    renderWithIntl(<NotificationsPage />);
    expect(screen.getByRole('link', { name: 'Masuk' })).toHaveAttribute(
      'href',
      expect.stringContaining('/login?redirect='),
    );
  });
});
