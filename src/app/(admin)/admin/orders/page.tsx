'use client';

import { Eye, Search, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useEffect, useRef, useState } from 'react';

import {
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPageHeader,
  AdminPagination,
  AdminStatTile,
  OrderStatusBadge,
} from '@/components/admin/admin-ui';
import { CsvExportButton } from '@/components/admin/catalog/csv-export-button';
import { orderLabel } from '@/components/admin/orders/order-action-dialogs';
import { OrderActionButtons, OrderStatusControl } from '@/components/admin/orders/order-actions';
import { PaymentStatusBadge } from '@/components/admin/orders/order-badges';
import { OrderDetailDialog } from '@/components/admin/orders/order-detail-dialog';
import { RefundNeededNotice } from '@/components/admin/orders/refund-needed-notice';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ADMIN_ORDER_STATUSES, orderStatusLabel } from '@/entities/admin/format';
import {
  useAdminCustomers,
  useAdminOrders,
  useAdminOrderStats,
  useExportOrdersCsv,
} from '@/entities/admin/hooks';
import {
  orderListFilters,
  orderListSearch,
  parseOrderListState,
  type OrderListUrlState,
} from '@/entities/admin/order-list-params';
import { needsRefund } from '@/entities/admin/order-workflow';
import type { AdminOrder, AdminOrderStatus } from '@/entities/admin/types';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import { useDebouncedValue } from '@/hooks/use-debounced-value';

const PAGE_SIZE = 20;
/** Radix Select cannot hold an empty value. */
const ALL = 'all';

export default function OrdersPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <OrdersPageContent />
    </Suspense>
  );
}

/** URLs end up in access logs and browser histories, so an email address stays out of them. */
const isPrivateSearch = (search: string) => search.includes('@');

function OrdersPageContent() {
  const t = useTranslations('admin.orders');
  const tAdmin = useTranslations('admin');
  const tExport = useTranslations('admin.catalog.export');
  const tCommon = useTranslations('admin.common');
  const { currency, date } = useAdminFormat();
  const access = useAdminAccess();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlState = parseOrderListState(new URLSearchParams(searchParams.toString()));
  const { page, status, from, to } = urlState;

  const [search, setSearch] = useState(urlState.q);
  const debouncedSearch = useDebouncedValue(search);
  // Follow the URL when it changes from outside (a link, the back button).
  const [seenQ, setSeenQ] = useState(urlState.q);
  if (urlState.q !== seenQ) {
    setSeenQ(urlState.q);
    if (urlState.q !== debouncedSearch && !isPrivateSearch(debouncedSearch)) setSearch(urlState.q);
  }
  // `?customer=<id>` comes from the customer list; the orders are searched by that email address.
  const customers = useAdminCustomers({ enabled: Boolean(urlState.customer) });
  const customerEmail = customers.data?.find(({ id }) => id === urlState.customer)?.email;
  const [seenCustomer, setSeenCustomer] = useState<string | undefined>(undefined);
  if (customerEmail && customerEmail !== seenCustomer) {
    setSeenCustomer(customerEmail);
    setSearch(customerEmail);
  }
  /** Set after cancelling a paid order, until dismissed. */
  const [refundNotice, setRefundNotice] = useState<string | null>(null);

  const replaceUrl = (patch: Partial<OrderListUrlState>) => {
    const query = orderListSearch({ ...urlState, ...patch });
    router.replace((query ? `${pathname}?${query}` : pathname) as never, { scroll: false });
  };

  const appliedSearch = useRef(debouncedSearch);
  useEffect(() => {
    // Still typing, or a customer's address is about to be searched for.
    if (search !== debouncedSearch) return;
    const isPrivate = isPrivateSearch(debouncedSearch) || isPrivateSearch(appliedSearch.current);
    appliedSearch.current = debouncedSearch;
    if (urlState.customer && debouncedSearch === (seenCustomer ?? '')) return;
    const q = isPrivateSearch(debouncedSearch) ? '' : debouncedSearch;
    // The URL does not show a private search, so its first page is asked for here.
    if (q !== urlState.q || urlState.customer || (isPrivate && page > 1)) {
      replaceUrl({ q, page: 1, customer: undefined });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced value
  }, [debouncedSearch]);

  const filters = orderListFilters({
    ...urlState,
    q: isPrivateSearch(debouncedSearch) ? debouncedSearch : urlState.q,
  });
  const query = useAdminOrders(
    { page, limit: PAGE_SIZE, ...filters },
    { enabled: !urlState.customer || !customers.isLoading },
  );
  const stats = useAdminOrderStats();
  const exportOrders = useExportOrdersCsv();

  const orders = query.data?.data ?? [];
  const totalItems = query.data?.pagination.totalItems ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  // A status change can empty the last page; step back to the last page that has rows.
  const emptyPastEnd = query.isSuccess && orders.length === 0 && page > 1;
  useEffect(() => {
    if (emptyPastEnd && totalPages < page) replaceUrl({ page: totalPages });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to landing on an empty page
  }, [emptyPastEnd, totalPages, page]);

  const hasFilters = Boolean(filters.search || status || from || to);
  const onRefundNeeded = (order: AdminOrder) => setRefundNotice(orderLabel(order));

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('title')}
        description={t('description')}
        actions={
          access.can('customers:read') ? (
            <CsvExportButton
              label={tExport('ordersLabel')}
              onExport={() => exportOrders.mutateAsync(filters)}
              testId="admin-orders-export"
            />
          ) : null
        }
      />

      {refundNotice ? (
        <RefundNeededNotice
          orderNumber={refundNotice}
          action={
            <Button
              size="icon"
              variant="ghost"
              aria-label={t('refundNeeded.dismiss')}
              onClick={() => setRefundNotice(null)}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          }
        />
      ) : null}

      {stats.data ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <AdminStatTile label={t('stats.total')} value={stats.data.totalOrders} />
          <AdminStatTile label={t('stats.pending')} value={stats.data.pendingOrders} />
          <AdminStatTile
            label={t('stats.revenue')}
            value={currency(stats.data.totalRevenue)}
            hint={t('stats.revenueBasis')}
          />
          <AdminStatTile
            label={t('stats.averageOrderValue')}
            value={currency(Math.round(stats.data.averageOrderValue))}
            hint={t('stats.averageOrderValueBasis', { count: stats.data.revenueOrders ?? 0 })}
          />
        </div>
      ) : null}

      <Card>
        <CardHeader className="gap-4 space-y-0">
          <CardTitle as="h2">
            {t('all')}
            {totalItems > 0 ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground">({totalItems})</span>
            ) : null}
          </CardTitle>
          <div className="grid grid-cols-2 items-end gap-3 lg:flex lg:flex-wrap">
            <div className="relative col-span-2 lg:w-72">
              <Search
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                placeholder={t('searchPlaceholder')}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="pl-10"
                aria-label={t('searchLabel')}
              />
            </div>
            <Select
              value={status ?? ALL}
              onValueChange={(value) =>
                replaceUrl({
                  status: value === ALL ? undefined : (value as AdminOrderStatus),
                  page: 1,
                })
              }
            >
              <SelectTrigger
                className="col-span-2 lg:w-48"
                aria-label={t('filterLabel')}
                data-testid="admin-orders-status-filter"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t('allStatuses')}</SelectItem>
                {ADMIN_ORDER_STATUSES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {orderStatusLabel(tAdmin, value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {(['from', 'to'] as const).map((key) => (
              <div key={key} className="min-w-0 space-y-1">
                <Label htmlFor={`orders-${key}`} className="text-xs text-muted-foreground">
                  {t(`dates.${key}`)}
                </Label>
                <Input
                  id={`orders-${key}`}
                  type="date"
                  className="min-w-0 lg:w-40"
                  value={urlState[key] ?? ''}
                  min={key === 'to' ? from : undefined}
                  max={key === 'from' ? to : undefined}
                  onChange={(event) =>
                    replaceUrl({ [key]: event.target.value || undefined, page: 1 })
                  }
                />
              </div>
            ))}
            {hasFilters ? (
              <Button
                variant="ghost"
                size="sm"
                className="col-span-2 justify-self-start"
                onClick={() => {
                  setSearch('');
                  replaceUrl({
                    q: '',
                    status: undefined,
                    from: undefined,
                    to: undefined,
                    page: 1,
                    customer: undefined,
                  });
                }}
              >
                <X className="mr-1 h-4 w-4" aria-hidden="true" />
                {t('clearFilters')}
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          {query.isPending ? (
            <AdminLoading label={t('loading')} />
          ) : query.isError && !query.data ? (
            <AdminError error={query.error} onRetry={() => void query.refetch()} />
          ) : orders.length === 0 ? (
            <AdminEmpty message={hasFilters ? t('empty') : t('none')} />
          ) : (
            <>
              <Table className="table-cards md:[&_td]:px-2 xl:[&_td]:px-3 md:[&_th]:px-2 xl:[&_th]:px-3">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('columns.order')}</TableHead>
                    <TableHead>{t('columns.customer')}</TableHead>
                    <TableHead className="text-right">{t('columns.total')}</TableHead>
                    <TableHead>{t('columns.payment')}</TableHead>
                    <TableHead>{tCommon('status')}</TableHead>
                    <TableHead className="text-right">{tCommon('actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((order) => (
                    <TableRow key={order.id} data-testid="admin-order-row" data-order-id={order.id}>
                      <TableCell>
                        <div>
                          <button
                            type="button"
                            className="whitespace-nowrap rounded-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => replaceUrl({ order: order.id })}
                          >
                            {orderLabel(order)}
                          </button>
                          <p className="text-xs text-muted-foreground">{date(order.createdAt)}</p>
                        </div>
                      </TableCell>
                      <TableCell data-label={t('columns.customer')}>
                        <div>
                          <p className="font-medium">{order.customerName ?? tCommon('guest')}</p>
                          <p
                            className="break-all text-xs text-muted-foreground md:max-w-44 md:truncate"
                            title={order.customerEmail ?? undefined}
                          >
                            {order.customerEmail ?? '-'}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell
                        data-label={t('columns.total')}
                        className="whitespace-nowrap text-right tabular-nums"
                      >
                        {currency(order.total, order.currency)}
                      </TableCell>
                      <TableCell data-label={t('columns.payment')}>
                        <div className="flex flex-col items-end gap-1 md:items-start">
                          <PaymentStatusBadge status={order.paymentStatus} />
                          {needsRefund(order) ? (
                            <Badge
                              variant="outline"
                              className="border-warning-line bg-warning-soft font-medium text-warning"
                            >
                              {t('refundNeeded.badge')}
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell data-label={tCommon('status')}>
                        <OrderStatusBadge status={order.status} />
                      </TableCell>
                      <TableCell>
                        <div className="flex w-full flex-wrap items-center justify-end gap-1 xl:flex-nowrap">
                          <OrderStatusControl order={order} onRefundNeeded={onRefundNeeded} />
                          <OrderActionButtons order={order} compact />
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t('viewDetailsFor', { order: orderLabel(order) })}
                            title={t('viewDetails')}
                            onClick={() => replaceUrl({ order: order.id })}
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <AdminPagination
                page={page}
                totalPages={totalPages}
                onPageChange={(next) => replaceUrl({ page: next })}
                disabled={query.isFetching}
              />
            </>
          )}
        </CardContent>
      </Card>

      {urlState.order ? (
        <OrderDetailDialog
          orderId={urlState.order}
          onClose={() => replaceUrl({ order: undefined })}
          onRefundNeeded={onRefundNeeded}
        />
      ) : null}
    </div>
  );
}
