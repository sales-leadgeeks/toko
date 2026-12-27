'use client';

import { AlertTriangle, Banknote, Package, PackageX, ShoppingCart, Users } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import {
  AdminError,
  AdminLoading,
  AdminPageHeader,
  AdminStatTile,
  OrderStatusBadge,
} from '@/components/admin/admin-ui';
import { OrderReference } from '@/components/admin/orders/order-reference';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAdminAnalyticsOverview, useAdminOrders } from '@/entities/admin/hooks';
import type { AdminAnalyticsRange } from '@/entities/admin/types';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { useAdminFormat } from '@/entities/admin/use-admin-format';

const RANGE_OPTIONS: AdminAnalyticsRange[] = ['7d', '30d', '90d', 'all'];

export default function AdminDashboard() {
  const t = useTranslations('admin.dashboard');
  const tRanges = useTranslations('admin.ranges');
  const tCommon = useTranslations('admin.common');
  const { currency, date } = useAdminFormat();
  const [range, setRange] = useState<AdminAnalyticsRange>('30d');
  const overview = useAdminAnalyticsOverview(range);

  const access = useAdminAccess();
  const canSeeOrders = access.can('orders:read');
  const recentOrders = useAdminOrders({ page: 1, limit: 5 }, { enabled: canSeeOrders });
  /** Where a stock card leads: variants can be edited there, products only listed. */
  const stockHref = access.can('inventory:read')
    ? '/admin/inventory'
    : access.can('catalog:read')
      ? '/admin/products'
      : null;

  const data = overview.data;
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <>
            <Select value={range} onValueChange={(value) => setRange(value as AdminAnalyticsRange)}>
              <SelectTrigger className="w-[160px]" aria-label={t('dateRange')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RANGE_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {tRanges(option)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {canSeeOrders ? (
              <Button asChild>
                <Link href="/admin/orders">{t('viewAllOrders')}</Link>
              </Button>
            ) : null}
          </>
        }
      />

      {overview.isLoading ? (
        <AdminLoading label={t('loading')} />
      ) : overview.isError ? (
        <AdminError error={overview.error} onRetry={() => void overview.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <AdminStatTile
              label={t('stats.revenue')}
              value={currency(data?.totalRevenue ?? 0)}
              icon={Banknote}
              hint={t('stats.revenueBasis')}
            />
            <AdminStatTile
              label={t('stats.averageOrderValue')}
              value={currency(Math.round(data?.averageOrderValue ?? 0))}
              hint={t('stats.averageOrderValueBasis', { count: data?.revenueOrders ?? 0 })}
            />
            <AdminStatTile
              label={t('stats.orders')}
              value={data?.totalOrders ?? 0}
              icon={ShoppingCart}
            />
            <AdminStatTile label={t('stats.pending')} value={data?.pendingOrders ?? 0} />
            <AdminStatTile label={t('stats.shipped')} value={data?.shippedOrders ?? 0} />
            <AdminStatTile label={t('stats.delivered')} value={data?.deliveredOrders ?? 0} />
            <AdminStatTile
              label={t('stats.products')}
              value={data?.totalProducts ?? 0}
              icon={Package}
            />
            <AdminStatTile
              label={t('stats.customers')}
              value={data?.totalCustomers ?? 0}
              icon={Users}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4" data-testid="dashboard-stock-cards">
            {(
              [
                {
                  key: 'low',
                  label: t('stats.lowStock'),
                  link: t('stats.lowStockLink'),
                  value: data?.lowStockProducts ?? 0,
                  icon: AlertTriangle,
                },
                {
                  key: 'out',
                  label: t('stats.outOfStock'),
                  link: t('stats.outOfStockLink'),
                  value: data?.outOfStockProducts ?? 0,
                  icon: PackageX,
                },
              ] as const
            ).map(({ key, label, link, value, icon }) =>
              stockHref ? (
                <Link
                  key={key}
                  href={`${stockHref}?stockStatus=${key}` as never}
                  className="group rounded-lg transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`${label}: ${t('stats.productsCount', { count: value })}. ${link}`}
                  data-testid={`dashboard-stock-${key}`}
                >
                  <AdminStatTile label={label} value={value} icon={icon} hint={link} />
                </Link>
              ) : (
                <AdminStatTile key={key} label={label} value={value} icon={icon} />
              ),
            )}
          </div>
        </>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {canSeeOrders ? (
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>{t('recentOrders')}</CardTitle>
            </CardHeader>
            <CardContent>
              {recentOrders.isLoading ? (
                <AdminLoading label={t('loadingOrders')} />
              ) : recentOrders.isError ? (
                <AdminError
                  error={recentOrders.error}
                  onRetry={() => void recentOrders.refetch()}
                />
              ) : (recentOrders.data?.data.length ?? 0) === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">{t('noOrders')}</p>
              ) : (
                <div className="space-y-4">
                  {recentOrders.data?.data.map((order) => (
                    <div key={order.id} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {order.customerName ?? order.customerEmail ?? tCommon('guest')}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          <OrderReference orderId={order.id} orderNumber={order.orderNumber} />
                          {' · '}
                          {date(order.createdAt)}
                        </p>
                      </div>
                      <div className="shrink-0 space-y-1 text-right">
                        <p className="text-sm font-medium">
                          {currency(order.total, order.currency)}
                        </p>
                        <OrderStatusBadge status={order.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>{t('topProducts')}</CardTitle>
          </CardHeader>
          <CardContent>
            {(data?.topProducts.length ?? 0) === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t('noSales')}</p>
            ) : (
              <div className="space-y-4">
                {data?.topProducts.map((product, index) => (
                  <div key={product.productId} className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-5 text-sm font-medium text-muted-foreground">
                        {index + 1}.
                      </span>
                      <p className="truncate text-sm font-medium">{product.title}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-medium">
                        {t('unitsSold', { count: product.unitsSold })}
                      </p>
                      <p className="text-xs text-muted-foreground">{currency(product.revenue)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
