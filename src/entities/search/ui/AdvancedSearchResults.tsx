'use client';

import { Search, X } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useRef, useState } from 'react';

import { ProductCard } from '@/components/product-card';
import { ProductShelf } from '@/components/product-shelf';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useProducts } from '@/entities/catalog/hooks';
import { useActiveFilterCount, SORT_OPTIONS, buildSearchUrl } from '@/entities/search/hooks';
import {
  PRICE_FILTER_MAX,
  PRODUCTS_PAGE_SIZE,
  parseSearchStateFromUrl,
  toProductApiParams,
} from '@/entities/search/lib/apiParams';
import { hasPriceFilter, priceRangeDisplayBounds } from '@/entities/search/lib/facets';
import type { SearchFilters, SortOption } from '@/entities/search/types';
import {
  AdvancedFilterSidebar as AdvancedFilterSidebarComponent,
  type FacetCountsState,
} from '@/entities/search/ui/AdvancedFilterSidebar';
import type { ProductFacets, ProductFacetTerm } from '@/lib/api/types';
import { useFormat } from '@/shared/i18n/use-format';
import { useErrorMessage } from '@/shared/lib/error-messages';
import { ProductCardSkeleton } from '@/shared/ui/skeletons/ProductCardSkeleton';

const ITEMS_PER_PAGE = PRODUCTS_PAGE_SIZE;

/** The name behind a slug from the URL, or the slug itself while the facets are loading. */
function facetName(terms: ProductFacetTerm[] | undefined, slug: string) {
  return terms?.find((term) => term.slug === slug)?.name ?? slug;
}

export function AdvancedSearchResults() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations('catalog');
  const errorMessage = useErrorMessage();
  const fmt = useFormat();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Parse initial filters from URL - compute directly from searchParams to avoid useEffect setState
  const initialFilters = useMemo(() => parseSearchStateFromUrl(searchParams), [searchParams]);
  const [filters, setFilters] = useState<SearchFilters>(initialFilters);
  const [currentPage, setCurrentPage] = useState(initialFilters.page || 1);
  const [sortBy, setSortBy] = useState<SortOption>(initialFilters.sortBy || 'relevance');

  // Re-sync local state when the URL changes (adjusting state during render instead of in an effect).
  const [syncedFilters, setSyncedFilters] = useState(initialFilters);
  if (syncedFilters !== initialFilters) {
    setSyncedFilters(initialFilters);
    setFilters(initialFilters);
    setCurrentPage(initialFilters.page || 1);
    setSortBy(initialFilters.sortBy || 'relevance');
  }

  const activeCount = useActiveFilterCount(filters);

  // Update URL when filters change
  const handleFiltersChange = useCallback(
    (newFilters: Partial<SearchFilters>) => {
      const updated = { ...filters, ...newFilters, page: 1 };
      setFilters(updated);
      setCurrentPage(1);
      router.push(buildSearchUrl({ ...updated, page: 1, sortBy }) as Route, { scroll: false });
    },
    [filters, sortBy, router],
  );

  const handlePageChange = useCallback(
    (page: number) => {
      setCurrentPage(page);
      router.push(buildSearchUrl({ ...filters, page, sortBy }) as Route, { scroll: false });
      // The buttons sit below the grid, so take the shopper back to the start of the new page.
      const heading = headingRef.current;
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
        heading.scrollIntoView?.({ block: 'start' });
      }
    },
    [filters, sortBy, router],
  );

  const handleSortChange = useCallback(
    (newSortBy: string) => {
      const validSortBy = newSortBy as SortOption;
      setSortBy(validSortBy);
      setCurrentPage(1);
      router.push(buildSearchUrl({ ...filters, page: 1, sortBy: validSortBy }) as Route, {
        scroll: false,
      });
    },
    [filters, router],
  );

  const handleClearFilters = useCallback(() => {
    const cleared: SearchFilters = {
      categories: [],
      brands: [],
      priceRange: [0, PRICE_FILTER_MAX],
      inStockOnly: false,
      sortBy: 'relevance',
      page: 1,
    };
    setFilters(cleared);
    setSortBy('relevance');
    setCurrentPage(1);
    router.push('/products' as Route, { scroll: false });
  }, [router]);

  // Build API params from filters (shared with the /products Server Component prefetch)
  const apiParams = useMemo(
    () => toProductApiParams(filters, sortBy, currentPage),
    [filters, sortBy, currentPage],
  );

  // Fetch products
  const {
    data: productsData,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useProducts(apiParams, {
    enabled: true,
  });

  // Keep the last facet counts while a new filter combination loads, so the
  // sidebar does not collapse into a skeleton on every click.
  const [lastFacets, setLastFacets] = useState<ProductFacets | undefined>(productsData?.facets);
  if (productsData && productsData.facets !== lastFacets) {
    setLastFacets(productsData.facets);
  }
  const facetCounts: FacetCountsState = {
    data: productsData ? productsData.facets : lastFacets,
    isLoading: !productsData && isFetching,
  };
  const searchMeta = productsData?.meta;
  const suggestions = searchMeta?.suggestions ?? [];

  const products = productsData?.data ?? [];
  const totalItems = productsData?.pagination?.totalItems ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
  const showLoadingState = isLoading || (!productsData && isFetching);

  // Active filters display
  const activeFilters = useMemo(() => {
    const items: Array<{ label: string; onRemove: () => void }> = [];

    if (filters.query) {
      items.push({
        label: t('chips.query', { query: filters.query }),
        onRemove: () => handleFiltersChange({ query: undefined }),
      });
    }
    filters.categories?.forEach((cat) => {
      items.push({
        label: t('chips.category', { value: facetName(lastFacets?.categories, cat) }),
        onRemove: () =>
          handleFiltersChange({ categories: filters.categories!.filter((c) => c !== cat) }),
      });
    });
    filters.brands?.forEach((brand) => {
      items.push({
        label: t('chips.brand', { value: facetName(lastFacets?.brands, brand) }),
        onRemove: () => handleFiltersChange({ brands: filters.brands!.filter((b) => b !== brand) }),
      });
    });
    if (hasPriceFilter(filters.priceRange)) {
      // Same bounds as the sidebar's price buckets (exclusive upper edge).
      const { min, max } = priceRangeDisplayBounds(filters.priceRange);
      items.push({
        label:
          max === null
            ? t('chips.priceFrom', { min: fmt.currency(min) })
            : t('chips.price', { min: fmt.currency(min), max: fmt.currency(max) }),
        onRemove: () => handleFiltersChange({ priceRange: undefined }),
      });
    }
    if (filters.inStockOnly) {
      items.push({
        label: t('chips.inStock'),
        onRemove: () => handleFiltersChange({ inStockOnly: false }),
      });
    }
    return items;
  }, [filters, fmt, handleFiltersChange, lastFacets, t]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1
            ref={headingRef}
            className="scroll-mt-28 break-words text-3xl font-bold tracking-tight"
          >
            {filters.query
              ? t('results.headingForQuery', { query: filters.query })
              : t('results.heading')}
          </h1>
          <p className="mt-1 text-muted-foreground" role="status">
            {showLoadingState
              ? t('results.loading')
              : error
                ? null
                : t('results.count', { count: totalItems })}
          </p>
        </div>

        {/* Active filters chips */}
        {activeCount > 0 && (
          <div className="flex flex-wrap gap-2">
            {activeFilters.map((filter) => (
              <span
                key={filter.label}
                className="inline-flex max-w-full items-center rounded-full bg-primary/10 pl-3 text-sm text-primary"
              >
                <span className="truncate">{filter.label}</span>
                <button
                  type="button"
                  onClick={filter.onRemove}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-primary/10"
                  aria-label={t('chips.removeNamed', { filter: filter.label })}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}
            {activeFilters.length > 1 && (
              <Button variant="ghost" size="sm" onClick={handleClearFilters}>
                {t('chips.clearAll', { count: activeCount })}
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Main Content Layout */}
      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Filter sidebar */}
        <AdvancedFilterSidebarComponent
          filters={filters}
          onFiltersChange={handleFiltersChange}
          onClearFilters={handleClearFilters}
          facetCounts={facetCounts}
        />

        {/* Results Area */}
        <section className="min-w-0 flex-1 space-y-6">
          {/* Toolbar */}
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              {/* Sort */}
              <Select value={sortBy} onValueChange={handleSortChange}>
                <SelectTrigger className="w-[200px]" aria-label={t('sort.label')}>
                  <SelectValue placeholder={t('sort.label')} />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {/* Without a search term the API's default order is newest first. */}
                      {option.value === 'relevance' && !filters.query
                        ? t('sort.options.newest')
                        : t(`sort.options.${option.labelKey}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {products.length > 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('results.showing', {
                  from: (currentPage - 1) * ITEMS_PER_PAGE + 1,
                  to: (currentPage - 1) * ITEMS_PER_PAGE + products.length,
                  total: totalItems,
                })}
              </p>
            ) : null}
          </div>

          {/* Results Grid */}
          {showLoadingState ? (
            <ProductCardSkeleton count={6} />
          ) : error && products.length === 0 ? (
            <div role="alert" className="rounded-2xl border border-dashed px-6 py-16 text-center">
              <p className="font-medium">{t('results.loadError')}</p>
              <p className="mt-1 text-sm text-muted-foreground">{errorMessage(error)}</p>
              <Button onClick={() => void refetch()} variant="outline" className="mt-4">
                {t('results.retry')}
              </Button>
            </div>
          ) : products.length === 0 && totalItems > 0 ? (
            <div className="space-y-4 rounded-2xl border border-dashed px-6 py-16 text-center">
              <p className="font-medium">{t('results.pageOutOfRange')}</p>
              <Button onClick={() => handlePageChange(1)} variant="outline">
                {t('results.firstPage')}
              </Button>
            </div>
          ) : products.length === 0 ? (
            <div className="space-y-8">
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-12 text-center">
                <Search className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
                <h2 className="text-xl font-semibold">{t('results.emptyTitle')}</h2>
                <p className="max-w-md text-sm text-muted-foreground">
                  {filters.query
                    ? t('results.emptyQuery')
                    : activeCount > 0
                      ? t('results.emptyFilters')
                      : t('results.emptyDefault')}
                </p>
                {activeCount > 0 ? (
                  <Button variant="outline" onClick={handleClearFilters}>
                    {t('results.clearFilters')}
                  </Button>
                ) : null}
              </div>
              {suggestions.length > 0 && (
                <nav aria-label={t('results.suggestionsLabel')} className="space-y-2">
                  <p className="text-sm font-medium">{t('results.didYouMean')}</p>
                  <ul className="flex flex-wrap justify-center gap-2">
                    {suggestions.map((suggestion) => (
                      <li key={suggestion.slug}>
                        <Link
                          href={`/products/${suggestion.slug}` as Route}
                          className="inline-flex items-center rounded-full border border-border px-3 py-1 text-sm text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        >
                          {suggestion.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              )}
              <ProductShelf
                title={t('results.popularTitle')}
                filters={{ sort: 'popularity:desc', limit: 4 }}
                limit={4}
              />
            </div>
          ) : (
            <>
              {searchMeta?.searchMode === 'fuzzy' && filters.query && (
                <p
                  role="status"
                  className="rounded-md border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground"
                >
                  {t('results.fuzzyNotice', { query: filters.query })}
                </p>
              )}
              <ul className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3" role="list">
                {products.map((product) => (
                  <li key={product.id} className="flex">
                    <ProductCard product={product} className="w-full" />
                  </li>
                ))}
              </ul>

              {/* Pagination */}
              {totalPages > 1 && (
                <nav
                  aria-label={t('results.pagination')}
                  className="flex flex-wrap items-center justify-center gap-2 pt-4"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage <= 1}
                  >
                    {t('results.previous')}
                  </Button>

                  <div className="flex items-center gap-1">
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let pageNum: number;
                      if (totalPages <= 5) {
                        pageNum = i + 1;
                      } else if (currentPage <= 3) {
                        pageNum = i + 1;
                      } else if (currentPage >= totalPages - 2) {
                        pageNum = totalPages - 4 + i;
                      } else {
                        pageNum = currentPage - 2 + i;
                      }
                      return (
                        <Button
                          key={pageNum}
                          variant={currentPage === pageNum ? 'default' : 'outline'}
                          size="sm"
                          className="h-9 w-9 p-0"
                          aria-label={t('results.page', { page: pageNum })}
                          aria-current={currentPage === pageNum ? 'page' : undefined}
                          onClick={() => handlePageChange(pageNum)}
                        >
                          {pageNum}
                        </Button>
                      );
                    })}
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage >= totalPages}
                  >
                    {t('results.next')}
                  </Button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
