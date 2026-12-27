'use client';

import { Truck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { AdminError, AdminLoading, OrderStatusBadge } from '@/components/admin/admin-ui';
import { orderLabel } from '@/components/admin/orders/order-action-dialogs';
import { OrderActionButtons, OrderStatusControl } from '@/components/admin/orders/order-actions';
import { PaymentStatusBadge } from '@/components/admin/orders/order-badges';
import { shortOrderId } from '@/components/admin/orders/order-reference';
import { RefundNeededNotice } from '@/components/admin/orders/refund-needed-notice';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAdminOrder } from '@/entities/admin/hooks';
import { needsRefund } from '@/entities/admin/order-workflow';
import type { AdminOrder, AdminOrderDetail } from '@/entities/admin/types';
import { useAdminFormat } from '@/entities/admin/use-admin-format';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

/** Non-empty text fields of the address and shipping snapshots, which are free-form JSON. */
function textOf(source: Record<string, unknown> | null | undefined, key: string): string {
  const value = source?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

function OrderDetails({
  order,
  onRefundNeeded,
}: {
  order: AdminOrderDetail;
  onRefundNeeded: (order: AdminOrder) => void;
}) {
  const t = useTranslations('admin.orders');
  const tCommon = useTranslations('admin.common');
  const { currency, date } = useAdminFormat();
  const money = (amount: number) => currency(amount, order.currency);
  const address = order.shippingAddress;
  const addressLines = [
    [textOf(address, 'receiverName'), textOf(address, 'phone')].filter(Boolean).join(' · '),
    textOf(address, 'addressLine1'),
    textOf(address, 'addressLine2'),
    [textOf(address, 'city'), textOf(address, 'province'), textOf(address, 'postalCode')]
      .filter(Boolean)
      .join(', '),
  ].filter(Boolean);
  const etd = textOf(order.shippingOption, 'etd');
  const shippingChoice = [
    textOf(order.shippingOption, 'courier').toUpperCase(),
    textOf(order.shippingOption, 'service'),
  ]
    .filter(Boolean)
    .join(' ');
  const totals: [label: string, amount: string][] = [
    [t('detail.subtotal'), money(order.subtotal)],
    ...(order.discount > 0
      ? ([
          [
            order.voucherCode
              ? t('detail.discountWithCode', { code: order.voucherCode })
              : t('detail.discount'),
            `-${money(order.discount)}`,
          ],
        ] as [string, string][])
      : []),
    [t('detail.shipping'), money(order.shipping)],
    [t('detail.tax'), money(order.tax)],
  ];

  return (
    <div className="space-y-5">
      {needsRefund(order) ? <RefundNeededNotice orderNumber={orderLabel(order)} /> : null}

      <div className="flex flex-wrap items-center gap-2" data-testid="admin-order-detail-actions">
        <OrderStatusBadge status={order.status} />
        <PaymentStatusBadge status={order.paymentStatus} />
        <OrderStatusControl order={order} onRefundNeeded={onRefundNeeded} />
        <OrderActionButtons order={order} />
      </div>

      <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
        <Section title={t('detail.customer')}>
          <p className="font-medium">{order.customerName ?? tCommon('guest')}</p>
          <p className="break-all text-sm text-muted-foreground">{order.customerEmail ?? '-'}</p>
        </Section>
        <Section title={t('detail.address')}>
          {addressLines.length > 0 ? (
            <address className="text-sm not-italic">
              {addressLines.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </address>
          ) : (
            <p className="text-sm text-muted-foreground">-</p>
          )}
        </Section>
        <Section title={t('detail.shippingChoice')}>
          <p className="text-sm">
            {shippingChoice || '-'}
            {etd ? ` · ${t('detail.etd', { etd })}` : ''}
          </p>
        </Section>
        <Section title={t('columns.tracking')}>
          {order.trackingNumber ? (
            <p className="flex items-center gap-2 text-sm">
              <Truck className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span className="break-all font-mono">{order.trackingNumber}</span>
              {order.courier ? (
                <span className="text-muted-foreground">({order.courier})</span>
              ) : null}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">{t('detail.noTracking')}</p>
          )}
        </Section>
      </div>

      <div className="border-t pt-4">
        <Section title={t('detail.items')}>
          <ul className="space-y-2">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.qty} × {money(item.unitPrice)}
                  </p>
                </div>
                <p className="shrink-0 tabular-nums">{money(item.subtotal)}</p>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <dl className="space-y-1 border-t pt-4 text-sm">
        {totals.map(([label, amount]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular-nums">{amount}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t pt-1 font-semibold">
          <dt>{t('detail.total')}</dt>
          <dd className="tabular-nums">{money(order.total)}</dd>
        </div>
      </dl>

      {order.notes ? (
        <div className="border-t pt-4">
          <Section title={t('detail.notes')}>
            <p className="whitespace-pre-wrap text-sm">{order.notes}</p>
          </Section>
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {t('detail.placed', { date: date(order.createdAt) })}
      </p>
    </div>
  );
}

export function OrderDetailDialog({
  orderId,
  onClose,
  onRefundNeeded,
}: {
  orderId: string;
  onClose: () => void;
  onRefundNeeded: (order: AdminOrder) => void;
}) {
  const t = useTranslations('admin.orders');
  const query = useAdminOrder(orderId);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {t('detail.title', { order: query.data?.orderNumber ?? shortOrderId(orderId) })}
          </DialogTitle>
          <DialogDescription className="sr-only">{t('detail.description')}</DialogDescription>
        </DialogHeader>
        {query.isLoading ? (
          <AdminLoading label={t('detail.loading')} />
        ) : query.isError && !query.data ? (
          <AdminError error={query.error} onRetry={() => void query.refetch()} />
        ) : query.data ? (
          <OrderDetails order={query.data} onRefundNeeded={onRefundNeeded} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
