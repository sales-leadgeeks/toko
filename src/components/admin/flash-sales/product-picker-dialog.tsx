'use client';

import { Check, Plus, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { AdminError, AdminLoading } from '@/components/admin/admin-ui';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAdminProducts } from '@/entities/admin/hooks';
import type { AdminProduct } from '@/entities/admin/types';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import { useDebouncedValue } from '@/hooks/use-debounced-value';

const RESULT_LIMIT = 20;

/**
 * Finds products by name on the server (a store can have more products than one page) and adds them
 * one by one. Only published products are offered, because the storefront hides the others.
 */
export function ProductPickerDialog({
  selectedIds,
  onAdd,
  onClose,
}: {
  selectedIds: ReadonlySet<string>;
  onAdd: (product: AdminProduct) => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.flashSales.picker');
  const { currency } = useAdminFormat();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim());
  const query = useAdminProducts({
    search: debouncedSearch || undefined,
    status: 'published',
    limit: RESULT_LIMIT,
  });
  const products = query.data?.data ?? [];
  const total = query.data?.pagination?.totalItems ?? products.length;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90dvh] flex-col">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            className="pl-10"
            aria-label={t('search')}
            placeholder={t('search')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            // Enter would otherwise submit nothing and close nothing; keep the focus here.
            onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
          />
        </div>
        <div className="min-h-40 flex-1 overflow-y-auto">
          {query.isLoading ? (
            <AdminLoading />
          ) : query.isError && !query.data ? (
            <AdminError error={query.error} onRetry={() => void query.refetch()} />
          ) : products.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t('empty')}</p>
          ) : (
            <ul className="divide-y" aria-label={t('results')}>
              {products.map((product) => {
                const added = selectedIds.has(product.id);
                return (
                  <li key={product.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{product.title}</p>
                      <p className="text-xs text-muted-foreground">{currency(product.price)}</p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={added}
                      aria-label={
                        added
                          ? t('addedLabel', { title: product.title })
                          : t('addLabel', { title: product.title })
                      }
                      onClick={() => onAdd(product)}
                    >
                      {added ? (
                        <Check className="mr-1 h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
                      )}
                      {added ? t('added') : t('add')}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {total > products.length ? (
          <p className="text-xs text-muted-foreground">
            {t('more', { shown: products.length, total })}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            {t('done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
