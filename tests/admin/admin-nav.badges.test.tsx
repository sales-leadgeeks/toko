import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiClient } = vi.hoisted(() => ({ apiClient: vi.fn() }));
vi.mock('@/lib/api/apiClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/apiClient')>()),
  apiClient,
}));
vi.mock(
  '@/components/providers/AuthProvider',
  async () => (await import('../utils/admin-auth')).authProviderMock,
);
vi.mock('next/navigation', () => ({ usePathname: () => '/admin' }));

import { signInAs } from '../utils/admin-auth';

import { AdminNav } from '@/components/admin/admin-nav';
import { useAdminNavBadges } from '@/components/admin/use-admin-nav-badges';

function Nav() {
  return <AdminNav badges={useAdminNavBadges()} />;
}

function renderNav() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Nav />
    </QueryClientProvider>,
  );
}

describe('admin navigation badges', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.mockImplementation(async (path: string) => ({
      data: [],
      pagination: { page: 1, perPage: 1, totalItems: path.startsWith('/admin/products') ? 7 : 0 },
    }));
  });

  it('counts products low on stock with one-row requests and hides a zero', async () => {
    signInAs('manager');
    renderNav();
    expect(await screen.findByTestId('admin-nav-badge-inventory')).toHaveTextContent(
      '7 produk stok menipis',
    );
    expect(apiClient).toHaveBeenCalledWith(
      '/admin/products?stockStatus=low&page=1&limit=1',
      expect.anything(),
    );
    await waitFor(() => expect(apiClient).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId('admin-nav-badge-refunds')).not.toBeInTheDocument();
  });

  it('asks for nothing a role may not read', () => {
    signInAs('support');
    renderNav();
    expect(apiClient).not.toHaveBeenCalled();
  });
});
