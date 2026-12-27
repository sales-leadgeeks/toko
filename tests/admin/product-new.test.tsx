import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import NewProductPage from '@/app/(admin)/admin/products/new/page';
import { setAccessToken } from '@/lib/api/apiClient';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/products/new',
  useRouter: () => ({ ...nav, prefetch: vi.fn() }),
}));
vi.mock(
  '@/components/providers/AuthProvider',
  async () => (await import('../utils/admin-auth')).authProviderMock,
);

describe('creating a product', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });
  beforeEach(() => setAccessToken('token'));

  // The API creates the product, stores the variants one by one and stops at the first taken SKU.
  it('keeps the variants that were not saved and completes the product with them', async () => {
    const user = userEvent.setup();
    const updates: unknown[] = [];
    server.use(
      http.get(apiPath('/admin/categories'), () => HttpResponse.json({ data: null })),
      http.get(apiPath('/admin/brands'), () => HttpResponse.json({ data: null })),
      http.post(apiPath('/admin/products'), () =>
        HttpResponse.json(
          {
            error: {
              code: 'CONFLICT',
              message: 'product created but a variant sku already exists',
              details: { id: 'p1' },
            },
          },
          { status: 409 },
        ),
      ),
      http.get(apiPath('/admin/products/p1'), () =>
        HttpResponse.json({
          data: {
            id: 'p1',
            title: 'Kaos',
            slug: 'kaos',
            price: 100_000,
            compareAt: null,
            inStock: false,
            thumbnail: null,
            badges: [],
            description: null,
            categoryId: null,
            brandId: null,
            status: 'published',
            lowStockThreshold: null,
            images: [],
            specs: [],
            variants: [{ id: 'v1', sku: 'S-1', price: 100_000, stock: 0, attributes: {} }],
          },
        }),
      ),
      http.patch(apiPath('/admin/products/p1'), async ({ request }) => {
        updates.push(await request.json());
        return HttpResponse.json({ data: { id: 'p1' } });
      }),
    );
    renderWithIntl(<NewProductPage />);
    await screen.findByTestId('product-form');
    await user.type(screen.getByTestId('product-form-title'), 'Kaos');
    const price = screen.getByTestId('product-form-price');
    await user.clear(price);
    await user.type(price, '100000');
    for (const [index, sku] of ['S-1', 'TAKEN', 'S-3'].entries()) {
      await user.click(screen.getByRole('button', { name: 'Tambah varian' }));
      await user.type(document.getElementById(`variant-sku-${index}`)!, sku);
    }
    const submit = screen.getByTestId('product-form-submit');
    await user.click(submit);
    await waitFor(() => expect(submit).toBeEnabled());

    const taken = document.getElementById('variant-sku-1')!;
    expect(taken).toHaveValue('TAKEN');
    expect(document.getElementById('variant-sku-2')).toHaveValue('S-3');
    await user.clear(taken);
    await user.type(taken, 'S-2');
    await user.click(submit);

    await waitFor(() => expect(updates).toHaveLength(1));
    expect(updates[0]).toMatchObject({ variants: [{ sku: 'S-2' }, { sku: 'S-3' }] });
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/admin/products'));
  });

  it('asks for a price instead of publishing at 0', async () => {
    const user = userEvent.setup();
    const created = vi.fn();
    server.use(
      http.get(apiPath('/admin/categories'), () => HttpResponse.json({ data: null })),
      http.get(apiPath('/admin/brands'), () => HttpResponse.json({ data: null })),
      http.post(apiPath('/admin/products'), () => {
        created();
        return HttpResponse.json({ data: { id: 'p1', slug: 'kaos' } }, { status: 201 });
      }),
    );
    renderWithIntl(<NewProductPage />);
    await screen.findByTestId('product-form');
    await user.type(screen.getByTestId('product-form-title'), 'Kaos');
    await user.click(screen.getByTestId('product-form-submit'));

    expect(screen.getByTestId('product-form-price')).toBeInvalid();
    expect(created).not.toHaveBeenCalled();
  });

  it('keeps the form when the connection drops for everything', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(apiPath('/admin/categories'), () => HttpResponse.json({ data: null })),
      http.get(apiPath('/admin/brands'), () => HttpResponse.json({ data: null })),
    );
    renderWithIntl(<NewProductPage />);
    await screen.findByTestId('product-form');
    await user.type(screen.getByTestId('product-form-title'), 'Kaos');
    await user.type(screen.getByTestId('product-form-price'), '1000');
    let failures = 0;
    const fail = () => {
      failures += 1;
      return HttpResponse.error();
    };
    server.use(
      http.get(apiPath('/admin/categories'), fail),
      http.get(apiPath('/admin/brands'), fail),
      http.post(apiPath('/admin/products'), fail),
    );
    await user.click(screen.getByTestId('product-form-submit'));

    await waitFor(() => expect(failures).toBeGreaterThanOrEqual(3));
    await waitFor(() => expect(screen.getByTestId('product-form-submit')).toBeEnabled());
    expect(screen.getByTestId('product-form-title')).toHaveValue('Kaos');
  });
});
