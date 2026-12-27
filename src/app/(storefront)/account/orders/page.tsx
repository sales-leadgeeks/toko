'use client';

import { ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import React, { useState } from 'react';

import { Price } from '@/components/price';
import { ProductImage } from '@/components/product-image';
import { PullToRefresh } from '@/components/pull-to-refresh';
import { Button } from '@/components/ui/button';
import { useOrdersQuery } from '@/entities/orders/api/hooks';
import { orderReference } from '@/entities/orders/reference';
import type { OrderListItem } from '@/entities/orders/schemas';
import { OrderStatusBadge } from '@/entities/orders/ui/OrderStatusBadge';
import { useFormat } from '@/shared/i18n/use-format';
import { useErrorMessage } from '@/shared/lib/error-messages';
import { emptyOrders } from '@/shared/ui/empty-presets';
import { EmptyState } from '@/shared/ui/EmptyState';
import { BaseSkeleton } from '@/shared/ui/skeletons/BaseSkeleton';

const PAGE_SIZE = 20;
const EMPTY_ORDERS: OrderListItem[] = [];

export default function OrderHistoryPage() {
  return (
    <React.Suspense fallback={<BaseSkeleton className="h-64 w-full" />}>
      <OrderHistoryContent />
    </React.Suspense>
  );
}

function OrderHistoryContent() {
  const t = useTranslations('account.orders');
  const errorMessage = useErrorMessage();
  const tEmpty = useTranslations('common.empty');
  const tCommon = useTranslations('common');
  const searchParams = useSearchParams();
  const emptyParam = searchParams.get('empty') || undefined;
  const errorParam = searchParams.get('error') || undefined;

  const [page, setPage] = useState(1);
  const [allOrders, setAllOrders] = useState<OrderListItem[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Use useMemo for stable params object to prevent infinite re-fetch
  const queryParams = React.useMemo(
    () => ({
      page,
      limit: PAGE_SIZE,
      empty: emptyParam,
      error: errorParam,
    }),
    [page, emptyParam, errorParam],
  );

  const { data, isLoading, error, refetch } = useOrdersQuery(queryParams);

  const orders = data?.data ?? EMPTY_ORDERS;

  React.useEffect(() => {
    if (page === 1) {
      setAllOrders(orders);
    } else {
      setAllOrders((prev) => [...prev, ...orders]);
    }
    const total = data?.pagination?.totalItems;
    setHasMore(total === undefined ? orders.length >= PAGE_SIZE : page * PAGE_SIZE < total);
    setIsLoadingMore(false);
  }, [data?.pagination?.totalItems, orders, page]);

  const handleLoadMore = () => {
    if (hasMore && !isLoadingMore && orders.length > 0) {
      setIsLoadingMore(true);
      setPage((p) => p + 1);
    }
  };

  if (isLoading && page === 1) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">{t('title')}</h1>
        </div>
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

  if (error) {
    return (
      <div className="space-y-3 rounded-xl border border-border bg-card p-8 text-center">
        <h1 className="font-semibold text-foreground">{t('loadFailed')}</h1>
        <p className="text-sm text-muted-foreground">{errorMessage(error)}</p>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          {t('retry')}
        </Button>
      </div>
    );
  }

  if (allOrders.length === 0) {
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
    <PullToRefresh
      onRefresh={() => {
        refetch();
        setPage(1);
        setAllOrders([]);
      }}
      className="space-y-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-muted-foreground">{t('description')}</p>
        </div>
      </div>

      <div className="grid gap-4">
        {allOrders.map((order) => (
          <OrderCard key={order.id} order={order} />
        ))}
      </div>

      {hasMore && (
        <div className="text-center">
          <Button
            variant="outline"
            onClick={handleLoadMore}
            disabled={isLoadingMore}
            className="w-full sm:w-auto"
          >
            {isLoadingMore ? tCommon('loading') : t('loadMore')}
          </Button>
        </div>
      )}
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
