'use client';

import { ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Price } from '@/components/price';
import { ProductImage } from '@/components/product-image';
import { PullToRefresh } from '@/components/pull-to-refresh';
import { Button } from '@/components/ui/button';
import { useOrderHistoryQuery } from '@/entities/orders/api/hooks';
import { orderReference } from '@/entities/orders/reference';
import type { OrderListItem } from '@/entities/orders/schemas';
import { OrderStatusBadge } from '@/entities/orders/ui/OrderStatusBadge';
import { useFormat } from '@/shared/i18n/use-format';
import { useErrorMessage } from '@/shared/lib/error-messages';
import { emptyOrders } from '@/shared/ui/empty-presets';
import { EmptyState } from '@/shared/ui/EmptyState';
import { QueryError } from '@/shared/ui/QueryError';
import { BaseSkeleton } from '@/shared/ui/skeletons/BaseSkeleton';

export default function OrderHistoryPage() {
  const t = useTranslations('account.orders');
  const errorMessage = useErrorMessage();
  const tEmpty = useTranslations('common.empty');
  const tCommon = useTranslations('common');
  const { data, isLoading, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useOrderHistoryQuery();

  // An order placed meanwhile shifts the pages, so one can arrive twice.
  const orders = [
    ...new Map(data?.pages.flatMap((page) => page.data.map((order) => [order.id, order]))).values(),
  ];

  if (isLoading) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-lg border p-4">
              <BaseSkeleton className="mb-2 h-6 w-1/3" />
              <BaseSkeleton className="h-4 w-1/4" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="space-y-3 rounded-xl border border-border bg-card p-8 text-center">
        <h1 className="font-semibold text-foreground">{t('loadFailed')}</h1>
        <p className="text-sm text-muted-foreground">{errorMessage(error)}</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          {t('retry')}
        </Button>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <EmptyState
          icon={<ShoppingBag aria-hidden="true" />}
          {...emptyOrders(tEmpty)}
          headingLevel={1}
        />
      </div>
    );
  }

  return (
    <PullToRefresh onRefresh={() => refetch()} className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-muted-foreground">{t('description')}</p>
        </div>
      </div>

      <div className="grid gap-4">
        {orders.map((order) => (
          <OrderCard key={order.id} order={order} />
        ))}
      </div>

      {error ? (
        <QueryError title={t('loadFailed')} error={error} onRetry={() => void fetchNextPage()} />
      ) : hasNextPage ? (
        <div className="text-center">
          <Button
            variant="outline"
            onClick={() => void fetchNextPage()}
            disabled={isFetchingNextPage}
            className="w-full sm:w-auto"
          >
            {isFetchingNextPage ? tCommon('loading') : t('loadMore')}
          </Button>
        </div>
      ) : null}
    </PullToRefresh>
  );
}

function OrderCard({ order }: { order: OrderListItem }) {
  const t = useTranslations('account');
  const fmt = useFormat();
  const isPending = order.status.toLowerCase() === 'pending_payment';

  return (
    <div className="flex flex-col gap-4 rounded-lg border p-4 transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        {order.thumbnailUrl ? (
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-border bg-muted">
            <ProductImage
              src={order.thumbnailUrl}
              alt=""
              fill
              className="object-cover"
              sizes="56px"
            />
          </div>
        ) : (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-border bg-muted">
            <ShoppingBag className="h-5 w-5 text-muted-foreground" />
          </div>
        )}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold">{orderReference(order)}</span>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="text-sm text-muted-foreground">{fmt.dateTime(order.createdAt)}</p>
          {order.itemCount ? (
            <p className="text-sm text-muted-foreground">
              {t('orders.itemCount', { count: order.itemCount })}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <div className="sm:text-right">
          <p className="text-xs text-muted-foreground">{t('orders.totalSpent')}</p>
          <Price
            amount={order.total}
            currency={order.currency || 'IDR'}
            className="text-sm font-bold text-foreground"
          />
        </div>
        <div className="flex gap-2">
          {isPending && (
            <Button asChild size="sm">
              <Link href={`/order/confirmation/${order.id}`}>{t('orders.pay')}</Link>
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link href={`/account/orders/${order.id}`}>{t('orders.detail')}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
