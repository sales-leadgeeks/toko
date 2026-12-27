import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import EditProductPage from '@/app/(admin)/admin/products/[id]/edit/page';
import { adminKeys } from '@/entities/admin/keys';
import type { AdminProductDetail } from '@/entities/admin/types';
import { setAccessToken } from '@/lib/api/apiClient';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';
import { Toaster } from '@/shared/ui/toast';

const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({
  notFound: vi.fn(),
  useParams: () => ({ id: 'p1' }),
  usePathname: () => '/admin/products/p1/edit',
  useRouter: () => ({ push: nav.push, replace: vi.fn(), prefetch: vi.fn() }),
}));
vi.mock(
  '@/components/providers/AuthProvider',
  async () => (await import('../utils/admin-auth')).authProviderMock,
);

const variant = (id: string, price: number, stock: number) => ({
  id,
  sku: `SKU-${id}`,
  price,
  stock,
  attributes: { size: id },
});

let product: AdminProductDetail;
let saved: unknown[];

function serve() {
  server.use(
    http.get(apiPath('/admin/products/p1'), () => HttpResponse.json({ data: product })),
    http.patch(apiPath('/admin/products/p1'), async ({ request }) => {
      saved.push(await request.json());
      return HttpResponse.json({ data: { id: 'p1' } });
    }),
    http.get(apiPath('/admin/categories'), () => HttpResponse.json({ data: null })),
    http.get(apiPath('/admin/brands'), () => HttpResponse.json({ data: null })),
  );
}

const form = () => screen.findByTestId('product-form');
const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByTestId('product-form-submit'));
const setValue = async (
  user: ReturnType<typeof userEvent.setup>,
  field: HTMLElement,
  value: string,
) => {
  await user.clear(field);
  await user.type(field, value);
};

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

beforeEach(() => {
  setAccessToken('token');
  nav.push.mockReset();
  saved = [];
  product = {
    id: 'p1',
    title: 'Kaos',
    slug: 'kaos',
    price: 100_000,
    compareAt: null,
    inStock: true,
    thumbnail: null,
    badges: [],
    description: null,
    categoryId: null,
    brandId: null,
    status: 'published',
    lowStockThreshold: null,
    images: [],
    specs: [],
    variants: [variant('S', 100_000, 10), variant('XXL', 120_000, 3)],
  } as unknown as AdminProductDetail;
  serve();
});

describe('editing a product', () => {
  it('sends only the corrected field, so stock sold meanwhile stays sold', async () => {
    const user = userEvent.setup();
    renderWithIntl(<EditProductPage />);
    await form();

    await setValue(user, screen.getByTestId('product-form-title'), 'Kaos Hitam');
    await save(user);
    await waitFor(() => expect(saved).toEqual([{ title: 'Kaos Hitam' }]));
  });

  it('moves variants that cost the same along with the product price', async () => {
    const user = userEvent.setup();
    renderWithIntl(<EditProductPage />);
    await form();

    await setValue(user, screen.getByTestId('product-form-price'), '80000');
    await save(user);
    await waitFor(() =>
      expect(saved).toEqual([
        { price: 80_000, variants: [{ id: 'S', attributes: { size: 'S' }, price: 80_000 }] },
      ]),
    );
  });

  it('puts a restocked product back on sale', async () => {
    const user = userEvent.setup();
    product.inStock = false;
    product.variants = [variant('S', 100_000, 0)] as AdminProductDetail['variants'];
    renderWithIntl(<EditProductPage />);
    await form();

    // The variants decide, so there is no separate switch to forget.
    expect(screen.queryByTestId('product-form-in-stock')).not.toBeInTheDocument();
    await setValue(user, screen.getByLabelText('Stok'), '10');
    await save(user);
    await waitFor(() =>
      expect(saved).toEqual([
        { inStock: true, variants: [{ id: 'S', attributes: { size: 'S' }, stock: 10 }] },
      ]),
    );
  });

  it('offers to remove new variants only, because the API keeps saved ones', async () => {
    const user = userEvent.setup();
    renderWithIntl(<EditProductPage />);
    await form();

    expect(screen.queryByRole('button', { name: /^Hapus varian/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Isi stok 0 untuk berhenti menjualnya/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tambah varian' }));
    await user.click(screen.getByRole('button', { name: 'Hapus varian 3' }));
    await save(user);
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/admin/products'));
    expect(saved).toEqual([]);
  });

  it('starts from the current product, not from an old copy in the cache', async () => {
    renderWithIntl(<EditProductPage />, {
      prepare: (client) =>
        client.setQueryData(adminKeys.product('p1'), { ...product, title: 'Judul lama' }),
    });
    expect(screen.queryByTestId('product-form')).not.toBeInTheDocument();
    await form();
    expect(screen.getByTestId('product-form-title')).toHaveValue('Kaos');
  });

  it('does not add a variant twice when a later one was refused', async () => {
    const user = userEvent.setup();
    server.use(
      http.patch(apiPath('/admin/products/p1'), async ({ request }) => {
        const body = (await request.json()) as { variants: { sku: string }[] };
        saved.push(body);
        if (saved.length > 1) return HttpResponse.json({ data: { id: 'p1' } });
        // The API stores the first new variant and stops at the second. Meanwhile somebody else
        // changed the description.
        product = {
          ...product,
          description: 'Dari orang lain',
          variants: [
            ...product.variants,
            { id: 'L', sku: 'NEW-L', price: 100_000, stock: 5, attributes: {} },
          ],
        } as AdminProductDetail;
        return HttpResponse.json(
          {
            error: {
              code: 'CONFLICT',
              message: 'product updated but a variant sku already exists',
            },
          },
          { status: 409 },
        );
      }),
    );
    renderWithIntl(<EditProductPage />);
    await form();
    for (const [index, sku] of [
      [2, 'NEW-L'],
      [3, 'TAKEN'],
    ] as const) {
      await user.click(screen.getByRole('button', { name: 'Tambah varian' }));
      await user.type(document.getElementById(`variant-sku-${index}`)!, sku);
    }
    await setValue(user, document.getElementById('variant-stock-2')!, '5');
    await save(user);
    await waitFor(() =>
      expect(screen.getByTestId('product-form-description')).toHaveValue('Dari orang lain'),
    );

    // The refused row is still there to be corrected.
    await setValue(user, document.getElementById('variant-sku-3')!, 'NEW-XL');
    await save(user);
    await waitFor(() => expect(saved).toHaveLength(2));
    expect(saved[1]).toEqual({
      inStock: true,
      variants: [{ sku: 'NEW-XL', price: 100_000, stock: 0, attributes: {} }],
    });
  });

  it('asks to complete a specification instead of dropping it', async () => {
    const user = userEvent.setup();
    renderWithIntl(<EditProductPage />, {
      wrapper: ({ children }) => (
        <>
          {children}
          <Toaster />
        </>
      ),
    });
    await form();
    await user.click(screen.getByRole('button', { name: 'Tambah spesifikasi' }));
    await user.type(screen.getByLabelText('Nama spesifikasi 1'), 'Bahan');
    await save(user);
    expect((await screen.findAllByText(/^Spesifikasi 1 belum lengkap/)).length).toBeGreaterThan(0);
    expect(saved).toEqual([]);
  });
});
