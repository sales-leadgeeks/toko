import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import CategoriesPage from '@/app/(admin)/admin/categories/page';
import { setAccessToken } from '@/lib/api/apiClient';
import { MOCK_ADMIN_TOKEN } from '@/mocks/fixtures';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

vi.mock(
  '@/components/providers/AuthProvider',
  async () => (await import('../utils/admin-auth')).authProviderMock,
);

describe('a category that cannot be saved', () => {
  beforeEach(() => setAccessToken(MOCK_ADMIN_TOKEN));
  afterEach(() => setAccessToken(null));

  it('is told that its slug is taken, without blaming a product', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(apiPath('/admin/categories'), () =>
        HttpResponse.json(
          { error: { code: 'CONFLICT', message: 'slug already exists' } },
          { status: 409 },
        ),
      ),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CategoriesPage />
      </QueryClientProvider>,
    );
    await user.click(await screen.findByRole('button', { name: 'Tambah Kategori' }));
    await user.type(screen.getByLabelText('Nama'), 'Kemeja');
    await user.click(screen.getByRole('button', { name: 'Buat' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Slug ini sudah dipakai');
    expect(alert).not.toHaveTextContent('produk');
  });
});
