'use client';

import { Search } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useEffect, useId, useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import {
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPageHeader,
  AdminPagination,
} from '@/components/admin/admin-ui';
import { StockStatusBadge } from '@/components/admin/catalog/status-badges';
import { UnsavedChangesDialog } from '@/components/admin/unsaved-changes-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  inventorySettingsOf,
  useAdminInventory,
  useStoreSettings,
  useUpdateAdminInventory,
  useUpdateLowStockThreshold,
} from '@/entities/admin/hooks';
import { STOCK_STATUSES } from '@/entities/admin/product-list-params';
import type { AdminInventoryItem, AdminStockStatus } from '@/entities/admin/types';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { usePagedList } from '@/entities/admin/use-paged-list';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui/toast';

const MAX_THRESHOLD = 1_000_000;
/** Stock is a 32-bit integer in the API. */
const MAX_STOCK = 2_147_483_647;
const PAGE_SIZE = 25;

/** `?stockStatus=low|out|in`, with the backend's `?lowStock=true` alias. */
function parseFilter(params: URLSearchParams): AdminStockStatus | undefined {
  const value = params.get('stockStatus');
  if (value && (STOCK_STATUSES as string[]).includes(value)) return value as AdminStockStatus;
  return params.get('lowStock') === 'true' ? 'low' : undefined;
}

/** Older backends omit `stockStatus`; classify with the same rule as the API. */
function stockStatusOf(item: AdminInventoryItem): AdminStockStatus {
  if (item.stockStatus) return item.stockStatus;
  const threshold = item.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;
  if (item.stock <= 0) return 'out';
  return threshold > 0 && item.stock <= threshold ? 'low' : 'in';
}

export default function InventoryPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <InventoryPageContent />
    </Suspense>
  );
}

function ThresholdCard({ canEdit }: { canEdit: boolean }) {
  const t = useTranslations('admin.inventory.threshold');
  const settings = useStoreSettings();
  const update = useUpdateLowStockThreshold();
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();
  const inputId = useId();
  const current =
    inventorySettingsOf(settings.data).lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const value = draft ?? String(current);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const threshold = Number(value);
    if (!/^\d+$/.test(value.trim()) || threshold > MAX_THRESHOLD) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    try {
      await update.mutateAsync({ threshold, current: settings.data });
      setDraft(null);
      toast({ title: t('saved'), variant: 'success' });
    } catch (error) {
      toast({
        title: t('failed'),
        description: adminErrorMessage(error, t('failed')),
        variant: 'destructive',
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2" className="text-base">
          {t('title')}
        </CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent>
        {settings.isError && !settings.data ? (
          <AdminError error={settings.error} onRetry={() => void settings.refetch()} />
        ) : (
          <form onSubmit={save} className="flex flex-wrap items-end gap-2" noValidate>
            <div className="space-y-2">
              <Label htmlFor={inputId}>{t('label')}</Label>
              <Input
                id={inputId}
                className="w-32"
                inputMode="numeric"
                value={value}
                disabled={settings.isLoading}
                readOnly={!canEdit}
                onChange={(event) => setDraft(event.target.value)}
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? `${inputId}-error` : undefined}
                data-testid="inventory-threshold-input"
              />
            </div>
            {canEdit ? (
              <Button
                type="submit"
                disabled={settings.isLoading || update.isPending}
                data-testid="inventory-threshold-save"
              >
                {t('save')}
              </Button>
            ) : null}
            {invalid ? (
              <p id={`${inputId}-error`} className="w-full text-sm text-destructive" role="alert">
                {t('invalid')}
              </p>
            ) : null}
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function InventoryPageContent() {
  const t = useTranslations('admin.inventory');
  const tStock = useTranslations('admin.catalog.stockStatus');
  const tCommon = useTranslations('admin.common');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const access = useAdminAccess();
  const canWrite = access.can('inventory:write');
  const filter = parseFilter(new URLSearchParams(searchParams.toString()));
  const urlQuery = searchParams.get('q') ?? '';
  const [search, setSearch] = useState(urlQuery);
  const debouncedSearch = useDebouncedValue(search);
  const query = useAdminInventory(filter ? { stockStatus: filter } : {});
  const update = useUpdateAdminInventory();
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // Typed but unsaved stock counts.
  const guard = useUnsavedChangesGuard(Object.values(drafts).some((draft) => draft.trim() !== ''));

  // Normalise the `lowStock=true` alias to the canonical parameter.
  useEffect(() => {
    if (searchParams.get('lowStock') === 'true' && !searchParams.get('stockStatus')) {
      router.replace(`${pathname}?stockStatus=low` as never, { scroll: false });
    }
  }, [pathname, router, searchParams]);

  const replaceUrl = (next: { stockStatus?: AdminStockStatus; q: string }) => {
    const params = new URLSearchParams();
    if (next.stockStatus) params.set('stockStatus', next.stockStatus);
    if (next.q) params.set('q', next.q);
    const queryString = params.toString();
    router.replace((queryString ? `${pathname}?${queryString}` : pathname) as never, {
      scroll: false,
    });
  };
  const setFilter = (next: AdminStockStatus | undefined) => {
    setPage(1);
    replaceUrl({ stockStatus: next, q: search.trim() });
  };

  useEffect(() => {
    if (debouncedSearch.trim() !== urlQuery) {
      replaceUrl({ stockStatus: filter, q: debouncedSearch.trim() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced value
  }, [debouncedSearch]);

  const save = async (id: string) => {
    const stock = Number(drafts[id]);
    if (!/^\d+$/.test((drafts[id] ?? '').trim()) || stock > MAX_STOCK) {
      toast({ title: t('toast.invalid'), variant: 'destructive' });
      return;
    }
    try {
      await update.mutateAsync({ id, data: { stock } });
      toast({ title: t('toast.updated'), variant: 'success' });
      setDrafts((current) => ({ ...current, [id]: '' }));
    } catch (error) {
      toast({
        title: t('toast.failed'),
        description: adminErrorMessage(error, t('toast.failed')),
        variant: 'destructive',
      });
    }
  };

  const term = debouncedSearch.trim().toLowerCase();
  const items = (query.data ?? []).filter(
    (item) => !term || `${item.productTitle} ${item.sku ?? ''}`.toLowerCase().includes(term),
  );
  const { page, setPage, totalPages, pageItems } = usePagedList(items, PAGE_SIZE);
  const options: (AdminStockStatus | undefined)[] = [undefined, 'low', 'out', 'in'];

  return (
    <div className="space-y-6">
      <AdminPageHeader title={t('title')} description={t('description')} />

      {access.can('settings:read') ? (
        <ThresholdCard canEdit={access.can('settings:write')} />
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label={t('filterLabel')}
          className="flex flex-wrap gap-2"
          data-testid="inventory-filter"
        >
          {options.map((option) => (
            <Button
              key={option ?? 'all'}
              type="button"
              size="sm"
              variant={filter === option ? 'default' : 'outline'}
              aria-pressed={filter === option}
              onClick={() => setFilter(option)}
            >
              {option ? tStock(option) : t('filterAll')}
            </Button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            className="pl-10"
            aria-label={t('searchLabel')}
            placeholder={t('searchLabel')}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {query.isLoading ? (
        <AdminLoading label={t('loading')} />
      ) : query.error && !query.data ? (
        <AdminError error={query.error} onRetry={() => void query.refetch()} />
      ) : items.length === 0 ? (
        <AdminEmpty message={filter || term ? t('emptyFiltered') : t('empty')} />
      ) : (
        <Card>
          <CardContent className="p-0">
            <ul className="divide-y" aria-label={t('title')}>
              {pageItems.map((item) => {
                const status = stockStatusOf(item);
                const threshold = item.lowStockThreshold;
                return (
                  <li
                    key={item.variantId}
                    className="grid gap-3 p-4 md:grid-cols-[1fr_auto_auto] md:items-center"
                    data-testid="inventory-row"
                    data-stock-status={status}
                  >
                    <div>
                      {access.can('catalog:write') ? (
                        <Link
                          href={`/admin/products/${item.productId}/edit` as never}
                          className="font-medium hover:underline"
                        >
                          {item.productTitle}
                        </Link>
                      ) : (
                        <p className="font-medium">{item.productTitle}</p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {item.sku ||
                          t('variantWithoutSku', {
                            reference: item.variantId.slice(0, 8).toUpperCase(),
                          })}
                      </p>
                    </div>
                    <div className="space-y-1 md:text-right">
                      <div className="flex items-center gap-2 md:justify-end">
                        <span
                          className={cn(
                            'text-sm font-semibold',
                            status !== 'in' && 'text-destructive',
                          )}
                        >
                          {t('available', { count: item.stock })}
                        </span>
                        <StockStatusBadge status={status} />
                      </div>
                      {threshold !== undefined ? (
                        <p className="text-xs text-muted-foreground">
                          {threshold > 0 ? t('thresholdHint', { threshold }) : t('thresholdOff')}
                        </p>
                      ) : null}
                    </div>
                    {canWrite ? (
                      <form
                        className="flex gap-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void save(item.variantId);
                        }}
                      >
                        <Input
                          aria-label={t('stockFor', {
                            title: item.sku
                              ? `${item.productTitle} (${item.sku})`
                              : item.productTitle,
                          })}
                          className="w-24"
                          inputMode="numeric"
                          placeholder={String(item.stock)}
                          value={drafts[item.variantId] ?? ''}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [item.variantId]: event.target.value,
                            }))
                          }
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={update.isPending || !(drafts[item.variantId] ?? '').trim()}
                        >
                          {tCommon('save')}
                        </Button>
                      </form>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <AdminPagination
              page={page}
              totalPages={totalPages}
              onPageChange={setPage}
              className="mt-0 border-t p-4"
            />
          </CardContent>
        </Card>
      )}
      <UnsavedChangesDialog guard={guard} />
    </div>
  );
}
