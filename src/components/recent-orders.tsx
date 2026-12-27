'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useOrders } from '@/entities/orders/api/hooks';
import { orderReference } from '@/entities/orders/reference';
import { OrderStatusBadge } from '@/entities/orders/ui/OrderStatusBadge';
import { cn } from '@/lib/utils';
import { useFormat } from '@/shared/i18n/use-format';
import { BaseSkeleton } from '@/shared/ui/skeletons/BaseSkeleton';

interface RecentOrdersProps {
  limit?: number;
  className?: string;
}

export function RecentOrders({ limit = 5, className }: RecentOrdersProps) {
  const t = useTranslations('account');
  const fmt = useFormat();
  const { data, isLoading, error } = useOrders(1, limit);

  if (isLoading) {
    return <RecentOrdersSkeleton />;
  }

  if (error || !data) {
    return null;
  }

  const orders = data.data || [];

  if (orders.length === 0) {
    return (
      <div className={cn('space-y-4', className)}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t('recentOrders.title')}</h2>
        </div>
        <div className="rounded-lg border border-dashed border-muted-foreground/40 p-8 text-center">
          <p className="text-sm text-muted-foreground">{t('recentOrders.empty')}</p>
          <Link
            href="/products"
            className="mt-2 inline-block text-sm font-medium text-primary hover:underline"
          >
            {t('recentOrders.startShopping')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('space-y-4', className)}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t('recentOrders.title')}</h2>
        {orders.length >= limit && (
          <Link href="/account/orders" className="text-sm font-medium text-primary hover:underline">
            {t('recentOrders.viewAll')}
          </Link>
        )}
      </div>
      <div className="space-y-3">
        {orders.map((order) => {
          return (
            <Link
              key={order.id}
              href={`/account/orders/${order.id}` as Route}
              className="block rounded-lg border bg-card p-4 transition-shadow hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="font-medium">{orderReference(order)}</p>
                    <OrderStatusBadge status={order.status} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {t('recentOrders.itemCount', { count: order.itemCount || 0 })}
                  </p>
                  <p className="text-xs text-muted-foreground">{fmt.date(order.createdAt)}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{fmt.currency(order.total)}</p>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function RecentOrdersSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <BaseSkeleton className="h-6 w-32" />
        <BaseSkeleton className="h-4 w-20" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="rounded-lg border p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 space-y-2">
                <BaseSkeleton className="h-5 w-32" />
                <BaseSkeleton className="h-4 w-20" />
                <BaseSkeleton className="h-3 w-24" />
              </div>
              <BaseSkeleton className="h-5 w-24" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
