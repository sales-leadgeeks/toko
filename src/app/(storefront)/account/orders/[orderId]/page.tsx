'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { OrderItemReviewCta } from './_components/OrderItemReviewCta';

import { CancelOrderModal } from '@/components/cancel-order-modal';
import { LineItemVariant } from '@/components/line-item-variant';
import { ProductImage } from '@/components/product-image';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { useCancelOrderMutation, useOrderQuery } from '@/entities/orders/api/hooks';
import { canOfferInvoice, isCancelledStatus } from '@/entities/orders/api/invoice';
import { orderReference } from '@/entities/orders/reference';
import { RETURNABLE_ORDER_STATUSES } from '@/entities/orders/returns';
import { InvoiceDownloadButton } from '@/entities/orders/ui/InvoiceDownloadButton';
import { OrderStatusBadge } from '@/entities/orders/ui/OrderStatusBadge';
import { RefundDueNotice, useIsRefunded } from '@/entities/payment/ui/RefundDueNotice';
import { ApiClientError } from '@/lib/api/apiClient';
import {
  humanizeStatus,
  orderStatusLabel,
  paymentMethodLabel,
  paymentStatusLabel,
} from '@/shared/i18n/status';
import { useFormat } from '@/shared/i18n/use-format';
import { isIdempotentReplay } from '@/shared/lib/idempotency';
import { EmptyState } from '@/shared/ui/EmptyState';
import { OrderTrackingSkeleton } from '@/shared/ui/skeletons/OrderTrackingSkeleton';
import { useToast } from '@/shared/ui/toast';

export default function OrderDetailPage() {
  const t = useTranslations('account');
  const fmt = useFormat();
  const params = useParams();
  const orderId = typeof params?.orderId === 'string' ? params.orderId : '';
  const { data: order, isLoading, error } = useOrderQuery(orderId);
  const isRefunded = useIsRefunded(order);
  const [isCancelOpen, setCancelOpen] = useState(false);
  const cancelMutation = useCancelOrderMutation(orderId);
  const { toast } = useToast();

  const isMissing =
    error instanceof ApiClientError && (error.status === 404 || error.status === 400);
  if (!orderId || isMissing) {
    return (
      <EmptyState
        title={t('orderDetail.notFoundTitle')}
        description={t('orderDetail.notFoundDescription')}
        cta={{ label: t('orderDetail.viewMyOrders'), href: '/account/orders' }}
        headingLevel={1}
      />
    );
  }

  if (isLoading) {
    return <OrderTrackingSkeleton />;
  }

  if (!order) {
    return (
      <EmptyState
        title={t('orderDetail.unavailableTitle')}
        description={t('orderDetail.unavailableDescription')}
        cta={{ label: t('orderDetail.backToOrders'), href: '/account/orders' }}
        headingLevel={1}
      />
    );
  }

  const currency = order.currency || 'IDR';
  const reference = orderReference(order);
  const status = order.status.toLowerCase();
  const isPendingPayment = status === 'pending_payment';
  const canReview = status === 'delivered';
  const canTrack = isOnItsWay(status) || Boolean(order.shipping?.trackingNumber);
  const timeline = buildStatusTimeline(order);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-7">
      <Breadcrumbs
        items={[
          { label: t('breadcrumb.home'), href: '/' },
          { label: t('breadcrumb.account'), href: '/account' },
          { label: t('breadcrumb.orders'), href: '/account/orders' },
          { label: reference },
        ]}
      />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">{t('orderDetail.orderNumber')}</p>
          <h1 className="font-display break-words text-3xl leading-none sm:text-4xl">
            {reference}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('orderDetail.createdAt', { date: fmt.dateTime(order.createdAt) })}
          </p>
        </div>
        <OrderStatusBadge status={order.status} className="px-3 py-1" />
      </div>

      <RefundDueNotice order={order} />

      <div className="flex flex-wrap gap-2">
        {isPendingPayment ? (
          <Button asChild>
            <Link href={`/order/confirmation/${order.id}`}>{t('orderDetail.payNow')}</Link>
          </Button>
        ) : null}
        {canTrack ? (
          <Button asChild variant="outline">
            <Link href={`/order/tracking/${order.id}`}>{t('orderDetail.trackShipment')}</Link>
          </Button>
        ) : null}
        {canOfferInvoice(order.status, isRefunded ? { status: 'refunded' } : order.payment) ? (
          <InvoiceDownloadButton
            orderId={order.id}
            orderNumber={reference}
            cancelled={isCancelledStatus(order.status)}
          />
        ) : null}
        {RETURNABLE_STATUSES.has(status) ? (
          <Button asChild variant="outline">
            <Link href={`/returns?orderId=${order.id}` as Route}>
              {t('orderDetail.requestReturn')}
            </Link>
          </Button>
        ) : null}
        {isPendingPayment ? (
          <Button type="button" variant="outline" onClick={() => setCancelOpen(true)}>
            {t('orderDetail.cancelOrder')}
          </Button>
        ) : null}
      </div>

      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-4">
          <section className="premium-surface rounded-2xl p-6">
            <h2 className="text-lg font-semibold">{t('orderDetail.items')}</h2>
            <ul className="mt-4 space-y-4">
              {order.items.map((item) => (
                <li key={item.id} className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row">
                  {item.imageUrl ? (
                    <ProductImage
                      src={item.imageUrl}
                      alt={item.productTitle}
                      width={64}
                      height={64}
                      className="h-16 w-16 rounded-md object-cover"
                    />
                  ) : (
                    <div className="h-16 w-16 rounded-md bg-muted" aria-hidden="true" />
                  )}
                  <div className="flex-1 space-y-1">
                    <Link href={`/products/${item.productSlug}`} className="font-medium">
                      {item.productTitle}
                    </Link>
                    <LineItemVariant slug={item.productSlug} variantId={item.variantId} />
                    <p className="text-xs text-muted-foreground">
                      {t('orderDetail.qtyPrice', {
                        qty: item.qty,
                        price: fmt.currency(Number(item.unitPrice) || 0, currency),
                      })}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2 text-right">
                    <div>
                      <p className="text-xs text-muted-foreground">{t('orderDetail.subtotal')}</p>
                      <p className="font-semibold">
                        {fmt.currency(Number(item.subtotal) || 0, currency)}
                      </p>
                    </div>
                    {canReview ? (
                      <OrderItemReviewCta
                        productId={item.productId}
                        productSlug={item.productSlug}
                        productTitle={item.productTitle}
                      />
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-lg border bg-card p-6">
            <h2 className="text-lg font-semibold">{t('orderDetail.statusTitle')}</h2>
            <ol className="mt-4 space-y-4">
              {timeline.map((entry, index) => {
                const isLast = index === timeline.length - 1;
                return (
                  <li key={`${entry.status}-${entry.timestamp}-${index}`} className="relative pl-6">
                    <span
                      className="absolute left-0 top-2 h-2.5 w-2.5 rounded-full bg-primary"
                      aria-hidden="true"
                    />
                    {!isLast ? (
                      <span
                        className="absolute left-[4px] top-4 h-full w-px bg-border"
                        aria-hidden="true"
                      />
                    ) : null}
                    <div className="space-y-1">
                      <p className="text-sm font-semibold">
                        {orderStatusLabel(t, entry.status) ?? humanizeStatus(entry.status)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {fmt.dateTime(entry.timestamp)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        <div className="space-y-4">
          <section className="rounded-lg border bg-card p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t('orderDetail.paymentSummary')}
            </h2>
            <div className="mt-3 space-y-2 text-sm">
              {order.payment ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{t('orderDetail.method')}</span>
                    <span className="font-medium">
                      {paymentMethodLabel(t, order.payment.method) ??
                        t('orderDetail.methodUnknown')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{t('orderDetail.paymentStatus')}</span>
                    <span className="font-medium">
                      {paymentStatusLabel(t, isRefunded ? 'refunded' : order.payment.status) ??
                        humanizeStatus(order.payment.status)}
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">{t('orderDetail.paymentPending')}</p>
              )}
            </div>
          </section>

          <section className="rounded-lg border bg-card p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t('orderDetail.shippingAddress')}
            </h2>
            <div className="mt-3 space-y-1 text-sm">
              <p className="font-medium">{order.shippingAddress.receiverName}</p>
              <p className="text-muted-foreground">{order.shippingAddress.phone}</p>
              <p className="text-muted-foreground">{order.shippingAddress.addressLine1}</p>
              {order.shippingAddress.addressLine2 ? (
                <p className="text-muted-foreground">{order.shippingAddress.addressLine2}</p>
              ) : null}
              <p className="text-muted-foreground">
                {order.shippingAddress.city}, {order.shippingAddress.province}{' '}
                {order.shippingAddress.postalCode}
              </p>
            </div>
          </section>

          <section className="rounded-lg border bg-card p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t('orderDetail.costBreakdown')}
            </h2>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">{t('orderDetail.subtotal')}</span>
                <span className="font-medium">
                  {fmt.currency(order.pricing.subtotal, currency)}
                </span>
              </div>
              {order.pricing.discount ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t('orderDetail.discount')}</span>
                  <span className="font-medium">
                    -{fmt.currency(order.pricing.discount, currency)}
                  </span>
                </div>
              ) : null}
              {order.pricing.tax ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t('orderDetail.tax')}</span>
                  <span className="font-medium">{fmt.currency(order.pricing.tax, currency)}</span>
                </div>
              ) : null}
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">{t('orderDetail.shippingFee')}</span>
                <span className="font-medium">
                  {fmt.currency(order.pricing.shipping, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t pt-2 font-semibold">
                <span>{t('orderDetail.total')}</span>
                <span>{fmt.currency(order.pricing.total, currency)}</span>
              </div>
            </div>
          </section>

          <section className="rounded-lg border bg-card p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t('orderDetail.shipping')}
            </h2>
            <div className="mt-3 space-y-2 text-sm">
              {order.shipping ? (
                <>
                  <p className="font-medium">
                    {[order.shipping.courier.toUpperCase(), order.shipping.service]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {order.shipping.trackingNumber ? (
                    <p className="text-muted-foreground">
                      {t('orderDetail.trackingNumber', { number: order.shipping.trackingNumber })}
                    </p>
                  ) : (
                    <p className="text-muted-foreground">{t('orderDetail.trackingPending')}</p>
                  )}
                  {order.shipping.estimatedDelivery ? (
                    <p className="text-muted-foreground">
                      {t('orderDetail.eta', {
                        date: fmt.dateTime(order.shipping.estimatedDelivery),
                      })}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="text-muted-foreground">{t(shippingPendingKey(order.status))}</p>
              )}
            </div>
          </section>
        </div>
      </div>
      <CancelOrderModal
        open={isCancelOpen}
        onOpenChange={setCancelOpen}
        isSubmitting={cancelMutation.isPending}
        onConfirm={async () => {
          try {
            await cancelMutation.mutateAsync();
            toast({
              variant: 'success',
              title: t('orderDetail.toast.cancelled'),
              description: t('orderDetail.toast.cancelledDescription'),
            });
            setCancelOpen(false);
          } catch (error) {
            if (isIdempotentReplay(error)) {
              // An earlier attempt of this cancel already reached the server.
              toast({ description: t('orderDetail.toast.cancelAlreadySubmitted') });
              setCancelOpen(false);
              return;
            }
            toast({
              variant: 'destructive',
              description: t('orderDetail.toast.cancelFailed'),
            });
          }
        }}
      />
    </div>
  );
}

function buildStatusTimeline(order: {
  status: string;
  createdAt: string;
  statusHistory?: Array<{
    status: string;
    at?: string | null;
    timestamp?: string | null;
  }> | null;
}) {
  const history = order.statusHistory?.length
    ? order.statusHistory
    : [{ status: order.status, timestamp: order.createdAt }];

  return [...history]
    .map((entry) => ({
      ...entry,
      timestamp: entry.timestamp || entry.at || order.createdAt,
    }))
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
}

const RETURNABLE_STATUSES = new Set(RETURNABLE_ORDER_STATUSES);

function isOnItsWay(status: string) {
  return status === 'shipped' || status === 'out_for_delivery';
}

/** Nothing about a parcel yet: say what that means for an order in this state. */
function shippingPendingKey(status: string) {
  const value = status.toLowerCase();
  if (value === 'cancelled' || value === 'expired') return 'orderDetail.shippingNone';
  if (isOnItsWay(value) || value === 'delivered') return 'orderDetail.shippingNoTracking';
  return 'orderDetail.shippingPending';
}
