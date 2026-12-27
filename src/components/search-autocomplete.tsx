'use client';

import { Clock, Search, X } from 'lucide-react';
import type { Route } from 'next';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState, useRef } from 'react';

import { ProductImage } from '@/components/product-image';
import { Input } from '@/components/ui/input';
import { useProducts } from '@/entities/catalog/hooks';
import { useProductFlashSale } from '@/entities/promo/flash-sales';
import type { Product } from '@/lib/api/types';
import { cn } from '@/lib/utils';
import { useFormat } from '@/shared/i18n/use-format';
import { useSearchStore } from '@/stores/search-store';

interface SearchAutocompleteProps {
  className?: string;
  placeholder?: string;
}

export function SearchAutocomplete({ className, placeholder }: SearchAutocompleteProps) {
  const t = useTranslations('nav.search');
  const router = useRouter();
  const params = useSearchParams();
  const paramsString = params.toString();
  const [value, setValue] = useState(() => params.get('q') ?? '');
  const [isOpen, setIsOpen] = useState(false);
  const [debouncedValue, setDebouncedValue] = useState(value);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recentSearches = useSearchStore((state) => state.recentSearches);
  const addRecentSearch = useSearchStore((state) => state.addRecentSearch);
  const removeRecentSearch = useSearchStore((state) => state.removeRecentSearch);
  const clearRecentSearches = useSearchStore((state) => state.clearRecentSearches);

  const {
    data: searchResults,
    isLoading,
    isError,
  } = useProducts(
    {
      q: debouncedValue,
      limit: 5,
    },
    {
      enabled: debouncedValue.length >= 2,
    },
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, 300);

    return () => clearTimeout(timer);
  }, [value]);

  useEffect(() => {
    const nextValue = new URLSearchParams(paramsString).get('q') ?? '';
    // Syncing local input with the URL query param is intentional external-state sync.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValue(nextValue);
  }, [paramsString]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearch = (searchTerm: string) => {
    if (searchTerm.trim()) {
      addRecentSearch(searchTerm);
      router.push(`/products?q=${encodeURIComponent(searchTerm)}` as Route);
      setIsOpen(false);
    }
  };

  const handleProductClick = (slug: string) => {
    router.push(`/products/${slug}` as Route);
    setIsOpen(false);
    setValue('');
  };

  const isSearching = value.trim().length >= 2;
  const isWaiting = isLoading || debouncedValue !== value;
  const hasPanel = isSearching || recentSearches.length > 0;

  return (
    <div
      ref={containerRef}
      className={cn('relative w-full max-w-lg', className)}
      role="search"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !isOpen) return;
        event.stopPropagation();
        // Focusing the field opens the panel, so close it afterwards.
        inputRef.current?.focus();
        setIsOpen(false);
      }}
      onBlur={(event) => {
        // Focus moved on to something outside, by keyboard or by pointer.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setIsOpen(false);
        }
      }}
    >
      <div className="relative flex items-center">
        <Search aria-hidden="true" className="absolute left-3 h-4 w-4 text-muted-foreground" />
        <Input
          ref={inputRef}
          aria-label={t('label')}
          data-search-input=""
          className="pl-10"
          placeholder={placeholder ?? t('placeholder')}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onClick={() => setIsOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              handleSearch(value);
            }
          }}
        />
      </div>

      {isOpen && hasPanel ? (
        <div className="absolute z-50 mt-2 w-full rounded-lg border bg-popover shadow-lg">
          {isSearching && !isWaiting && searchResults && searchResults.data.length > 0 ? (
            <div className="p-2">
              <p className="px-3 py-2 text-xs font-semibold text-muted-foreground">
                {t('products')}
              </p>
              <ul>
                {searchResults.data.map((product) => (
                  <li key={product.id}>
                    <button
                      type="button"
                      onClick={() => handleProductClick(product.slug)}
                      className="flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-accent"
                    >
                      {product.imageUrl && (
                        <ProductImage
                          src={product.imageUrl}
                          alt={product.title}
                          width={40}
                          height={40}
                          className="h-10 w-10 rounded object-cover"
                          loading="lazy"
                        />
                      )}
                      <div className="flex-1 overflow-hidden">
                        <p className="truncate text-sm font-medium">{product.title}</p>
                        <p className="text-xs text-muted-foreground">
                          <CurrentPrice product={product} />
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
              {searchResults.pagination.totalItems > 5 && (
                <button
                  type="button"
                  onClick={() => handleSearch(debouncedValue)}
                  className="mt-2 w-full rounded-md border-t py-2 text-center text-sm text-primary hover:bg-accent"
                >
                  {t('viewAll', { count: searchResults.pagination.totalItems })}
                </button>
              )}
            </div>
          ) : isSearching ? (
            <div className="p-4 text-center text-sm text-muted-foreground">
              <p role="status">{t(isWaiting ? 'searching' : isError ? 'failed' : 'noResults')}</p>
            </div>
          ) : (
            <div className="p-2">
              {recentSearches.length > 0 && (
                <div className="mb-2">
                  <div className="flex items-center justify-between px-3 py-2">
                    <p className="text-xs font-semibold text-muted-foreground">
                      <Clock className="mr-1 inline h-3 w-3" />
                      {t('recent')}
                    </p>
                    <button
                      type="button"
                      onClick={clearRecentSearches}
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      {t('clearRecent')}
                    </button>
                  </div>
                  <ul>
                    {recentSearches.map((search) => (
                      <li
                        key={search}
                        className="group flex items-center rounded-md hover:bg-accent"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setValue(search);
                            handleSearch(search);
                          }}
                          className="flex-1 px-3 py-2 text-left text-sm"
                        >
                          {search}
                        </button>
                        <button
                          type="button"
                          aria-label={t('removeRecent', { term: search })}
                          onClick={() => removeRecentSearch(search)}
                          className="mr-2 rounded p-1 text-muted-foreground hover:text-foreground"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function CurrentPrice({ product }: { product: Product }) {
  const fmt = useFormat();
  const sale = useProductFlashSale(product.id, { regularPrice: product.price });
  return <>{fmt.currency(sale?.price ?? product.price)}</>;
}
