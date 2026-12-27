'use client';

import { Banknote, Package, ShoppingCart, TrendingUp, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import {
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPageHeader,
  AdminStatTile,
} from '@/components/admin/admin-ui';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { orderStatusLabel } from '@/entities/admin/format';
import { useAdminAnalyticsOverview } from '@/entities/admin/hooks';
import type { AdminAnalyticsRange, AdminOrderStatus } from '@/entities/admin/types';
import { useAdminFormat } from '@/entities/admin/use-admin-format';

const RANGE_OPTIONS: AdminAnalyticsRange[] = ['7d', '30d', '90d', 'all'];

/** Statuses the overview endpoint counts, in fulfilment order. It has no count of packed orders. */
const FUNNEL: {
  status: AdminOrderStatus;
  key:
    | 'pendingOrders'
    | 'paidOrders'
    | 'shippedOrders'
    | 'deliveredOrders'
    | 'cancelledOrders'
    | 'expiredOrders';
  className: string;
}[] = [
  { status: 'PENDING_PAYMENT', key: 'pendingOrders', className: 'bg-primary' },
  { status: 'PAID', key: 'paidOrders', className: 'bg-primary' },
  { status: 'SHIPPED', key: 'shippedOrders', className: 'bg-primary' },
  { status: 'DELIVERED', key: 'deliveredOrders', className: 'bg-primary' },
  { status: 'CANCELLED', key: 'cancelledOrders', className: 'bg-danger' },
  { status: 'EXPIRED', key: 'expiredOrders', className: 'bg-danger' },
];

export default function AnalyticsPage() {
  const t = useTranslations('admin.analytics');
  const tAdmin = useTranslations('admin');
  const { currency } = useAdminFormat();
  const [range, setRange] = useState<AdminAnalyticsRange>('30d');
  const overview = useAdminAnalyticsOverview(range);
  const data = overview.data;

  const summary: { label: string; value: string; icon: typeof Banknote; hint?: string }[] = [
    {
      label: t('summary.revenue'),
      value: currency(data?.totalRevenue ?? 0),
      icon: Banknote,
      hint: t('summary.revenueBasis'),
    },
    { label: t('summary.orders'), value: String(data?.totalOrders ?? 0), icon: ShoppingCart },
    {
      label: t('summary.averageOrderValue'),
      value: currency(data?.averageOrderValue ?? 0),
      icon: TrendingUp,
      hint: t('summary.averageOrderValueBasis', { count: data?.revenueOrders ?? 0 }),
    },
    { label: t('summary.customers'), value: String(data?.totalCustomers ?? 0), icon: Users },
    { label: t('summary.products'), value: String(data?.totalProducts ?? 0), icon: Package },
  ];

  // Scale bars against the busiest status so small buckets stay visible.
  const funnelMax = data ? Math.max(1, ...FUNNEL.map((entry) => data[entry.key] ?? 0)) : 1;
  const topRevenueMax = data
    ? Math.max(1, ...data.topProducts.map((product) => product.revenue))
    : 1;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('title')}
        description={`${t('description')}. ${tAdmin('ranges.note')}`}
        actions={
          <Select value={range} onValueChange={(value) => setRange(value as AdminAnalyticsRange)}>
            <SelectTrigger className="w-[160px]" aria-label={t('dateRange')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGE_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {tAdmin(`ranges.${option}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {overview.isLoading ? (
        <AdminLoading label={t('loading')} />
      ) : overview.isError && !overview.data ? (
        <AdminError error={overview.error} onRetry={() => void overview.refetch()} />
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-5">
            {summary.map((item) => (
              <AdminStatTile key={item.label} {...item} />
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle as="h2">{t('ordersByStatus')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {FUNNEL.map((entry) => {
                  const count = data[entry.key] ?? 0;
                  return (
                    <div key={entry.status} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span>{orderStatusLabel(tAdmin, entry.status)}</span>
                        <span className="font-medium tabular-nums">{count}</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted">
                        <div
                          className={`h-2 rounded-full ${entry.className}`}
                          style={{ width: `${(count / funnelMax) * 100}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                <p className="text-xs text-muted-foreground">{t('ordersByStatusNote')}</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle as="h2">{t('revenueShare')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {data.topProducts.length === 0 ? (
                  <AdminEmpty message={t('noSales')} />
                ) : (
                  data.topProducts.slice(0, 8).map((product) => (
                    <div key={product.productId} className="space-y-1">
                      <div className="flex items-center justify-between gap-4 text-sm">
                        <span className="truncate">{product.title}</span>
                        <span className="whitespace-nowrap font-medium tabular-nums">
                          {currency(product.revenue)}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted">
                        <div
                          className="h-2 rounded-full bg-primary"
                          style={{ width: `${(product.revenue / topRevenueMax) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle as="h2">{t('topProducts')}</CardTitle>
            </CardHeader>
            <CardContent>
              {data.topProducts.length === 0 ? (
                <AdminEmpty message={t('noSales')} />
              ) : (
                <div className="overflow-x-auto">
                  <Table className="table-cards">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">#</TableHead>
                        <TableHead>{t('columns.product')}</TableHead>
                        <TableHead className="text-right">{t('columns.unitsSold')}</TableHead>
                        <TableHead className="text-right">{t('columns.revenue')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.topProducts.map((product, index) => (
                        <TableRow key={product.productId}>
                          <TableCell className="cards-hidden text-muted-foreground">
                            {index + 1}
                          </TableCell>
                          <TableCell>
                            <p className="font-medium">{product.title}</p>
                          </TableCell>
                          <TableCell
                            data-label={t('columns.unitsSold')}
                            className="text-right tabular-nums"
                          >
                            {product.unitsSold}
                          </TableCell>
                          <TableCell
                            data-label={t('columns.revenue')}
                            className="text-right tabular-nums"
                          >
                            {currency(product.revenue)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
