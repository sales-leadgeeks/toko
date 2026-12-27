import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTranslator } from 'next-intl';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import enMessages from '../../messages/en.json';
import idMessages from '../../messages/id.json';
import { renderWithIntl } from '../utils/renderWithIntl';

import { ProductCard } from '@/components/product-card';
import { AdvancedFilterSidebar } from '@/entities/search/ui/AdvancedFilterSidebar';
import { AdvancedSearchResults } from '@/entities/search/ui/AdvancedSearchResults';
import type { Product } from '@/lib/api/types';
import { emptyCart } from '@/shared/ui/empty-presets';
import { useCompareStore } from '@/stores/compare-store';

const searchState = vi.hoisted(() => ({
  params: new URLSearchParams(),
  products: {
    data: [] as unknown[],
    pagination: { totalItems: 0 },
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => searchState.params,
  usePathname: () => '/products',
}));
vi.mock('@/entities/catalog/hooks', () => ({
  useProducts: () => ({
    data: searchState.products,
    isLoading: false,
    isFetching: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/entities/search/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/search/hooks')>()),
  useSearchFacetsQuery: () => ({
    data: [
      {
        name: 'categories',
        label: 'Kategori',
        type: 'category',
        multiSelect: true,
        values: [{ value: 'fashion', label: 'Fashion', count: 0, selected: false }],
      },
    ],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useSaveSearchMutation: () => ({ mutate: vi.fn() }),
}));
vi.mock('@/entities/cart/hooks', () => ({
  useAddToCartMutation: () => ({ mutate: vi.fn(), isProductInFlight: () => false }),
}));
vi.mock('@/entities/favorites/hooks', () => ({
  useIsFavorite: () => false,
  useToggleFavoriteMutation: () => ({ toggle: vi.fn(), isProductInFlight: () => false }),
}));
vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => ({ isAuthenticated: false, user: null }),
  useOptionalAuth: () => ({ isAuthenticated: false, user: null }),
}));

const ResizeObserverMock = class {
  observe() {}

  unobserve() {}

  disconnect() {}
};

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverMock);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const product: Product = {
  id: 'p1',
  title: 'Oak Chair',
  slug: 'oak-chair',
  price: 250000,
  currency: 'IDR',
  stock: 0,
  inStock: false,
  rating: 4,
  reviewCount: 3,
};

describe('catalog listing in English', () => {
  beforeEach(() => {
    searchState.params = new URLSearchParams();
    searchState.products = { data: [], pagination: { totalItems: 0 } };
    useCompareStore.setState({ productIds: [] });
  });

  it('product card translates its actions and toggles', () => {
    renderWithIntl(<ProductCard product={product} />, { locale: 'en' });

    expect(screen.getByRole('button', { name: 'Quick View' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sold out' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add to favorites' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to comparison' })).toBeInTheDocument();
  });

  it('product card keeps the Indonesian text by default', () => {
    renderWithIntl(<ProductCard product={{ ...product, stock: 5, inStock: true }} />);

    expect(screen.getByRole('button', { name: 'Lihat Cepat' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keranjang' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Tambahkan ke favorit' })).toBeInTheDocument();
  });

  it('search results render the header, chips, sort and empty state in English', () => {
    searchState.params = new URLSearchParams('q=chair&inStock=true');

    renderWithIntl(<AdvancedSearchResults />, { locale: 'en' });

    expect(
      screen.getByRole('heading', { level: 1, name: 'Results for “chair”' }),
    ).toBeInTheDocument();
    expect(screen.getByText('0 products found')).toBeInTheDocument();
    expect(screen.getByText('Search: "chair"')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove filter In Stock' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Sort' })).toHaveTextContent('Relevance');
    expect(screen.getByRole('heading', { name: 'No products found' })).toBeInTheDocument();
    expect(screen.getByText(/Try a more general keyword/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear search and filters' })).toBeInTheDocument();
  });

  it('does not show a discount or rating filter the API cannot apply', () => {
    searchState.params = new URLSearchParams('discount=true&rating=4');

    renderWithIntl(<AdvancedSearchResults />, { locale: 'en' });

    expect(screen.queryByRole('button', { name: /^Remove filter/ })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'All products' })).toBeInTheDocument();
    // Without a search term the default order is newest first, not relevance.
    expect(screen.getByRole('combobox', { name: 'Sort' })).toHaveTextContent('Newest');
  });

  it('search results pluralise the English count and translate pagination', () => {
    searchState.products = {
      data: [{ ...product, stock: 5, inStock: true }],
      pagination: { totalItems: 1 },
    };

    renderWithIntl(<AdvancedSearchResults />, { locale: 'en' });

    expect(screen.getByText('1 product found')).toBeInTheDocument();
    expect(screen.getByText('Showing 1 - 1 of 1')).toBeInTheDocument();
  });

  it('advanced filter sidebar renders its sections and actions in English', async () => {
    renderWithIntl(
      <AdvancedFilterSidebar
        filters={{ categories: [], brands: [], priceRange: [0, 10000000] }}
        onFiltersChange={vi.fn()}
      />,
      { locale: 'en' },
    );

    expect(screen.getByRole('heading', { name: 'Filters' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Categories' })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Price' })[0]).toBeInTheDocument();
    expect(screen.getAllByText('Price Range')[0]).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Alert' })).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Filters' }));
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByText('Filter Products')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Apply' })).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });
});

describe('empty-state presets with a translator', () => {
  const t = createTranslator({ locale: 'en', messages: enMessages, namespace: 'common.empty' });

  it('builds English presets from the common.empty catalog', () => {
    expect(emptyCart(t)).toEqual({
      title: 'Your shopping cart is empty',
      description: 'Items you add will appear here.',
      cta: { label: 'Shop now', href: '/products' },
    });
  });

  it('builds the Indonesian preset', () => {
    const id = createTranslator({ locale: 'id', messages: idMessages, namespace: 'common.empty' });

    expect(emptyCart(id)).toEqual({
      title: 'Keranjang belanja kosong',
      description: 'Barang yang Anda tambahkan akan muncul di sini.',
      cta: { label: 'Belanja sekarang', href: '/products' },
    });
  });
});
