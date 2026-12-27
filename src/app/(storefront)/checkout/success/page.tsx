'use client';

import { CheckCircle2, Clock } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useEffect } from 'react';

import { OrderSummary } from '../_components/OrderSummary';
import { getOrderIdParam } from '../_lib/payment-status';

import { CheckoutStepper } from '@/components/checkout-stepper';
import { CustomerGuard } from '@/components/customer-guard';
import { Button } from '@/components/ui/button';
import { clearOrderDraft } from '@/entities/checkout/utils/draftStorage';
import { useOrderQuery } from '@/entities/orders/api/hooks';
import { orderReference } from '@/entities/orders/reference';
import { RefundDueNotice } from '@/entities/payment/ui/RefundDueNotice';
import { paymentMethodLabel } from '@/shared/i18n/status';
import { EmptyState } from '@/shared/ui/EmptyState';
import { OrderTrackingSkeleton } from '@/shared/ui/skeletons/OrderTrackingSkeleton';

export default function CheckoutSuccessPage() {
  return (
    <Suspense fallback={<OrderTrackingSkeleton />}>
      <CustomerGuard>
        <CheckoutSuccessContent />
      </CustomerGuard>
    </Suspense>
  );
}

function CheckoutSuccessContent() {
  const t = useTranslations('checkout');
  const tAccount = useTranslations('account');
  const orderId = getOrderIdParam(useSearchParams());
  // The address bar proves nothing: what this page says comes from the order itself.
  const { data: order, isLoading, isError, refetch } = useOrderQuery(orderId);

  useEffect(() => {
    if (orderId) clearOrderDraft(orderId);
  }, [orderId]);

  if (!orderId) {
    return (
      <EmptyState
        title={t('success.missing.title')}
        description={t('success.missing.description')}
        cta={{ label: t('success.missing.action'), href: '/account/orders' }}
        headingLevel={1}
      />
    );
  }

  if (isLoading) return <OrderTrackingSkeleton />;

  const orderHref = `/order/confirmation/${encodeURIComponent(orderId)}` as Route;

  // A failed refresh in the background keeps the order that is on screen.
  if (!order) {
    return (
      <div role="alert" className="space-y-4 py-16 text-center">
        <h1 className="text-2xl font-bold">{t('success.unavailable.title')}</h1>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">
          {t('success.unavailable.description')}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button onClick={() => void refetch()}>{t('success.unavailable.retry')}</Button>
          <Button asChild variant="outline">
            <Link href="/account/orders">{t('success.missing.action')}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const status = order.status.toLowerCase();
  const isUnpaid = status === 'pending_payment';
  const isStopped = status === 'cancelled' || status === 'expired';
  const outcome = isUnpaid ? 'waiting' : isStopped ? 'stopped' : 'paid';
  const Icon = outcome === 'paid' ? CheckCircle2 : Clock;
  const method = order.payment ? paymentMethodLabel(tAccount, order.payment.method) : undefined;
  const { shippingAddress: address } = order;

  return (
    <div className="space-y-8">
      <CheckoutStepper current="success" />
      <div className="space-y-2 text-center">
        <Icon
          aria-hidden="true"
          className={
            outcome === 'paid' ? 'mx-auto h-14 w-14 text-success' : 'mx-auto h-14 w-14 text-warning'
          }
        />
        <h1 className="text-3xl font-bold">{t(`success.${outcome}.title`)}</h1>
        <RefundDueNotice order={order} className="mx-auto max-w-xl" />
        <p className="text-muted-foreground">
          {t.rich(`success.${outcome}.description`, {
            number: orderReference(order),
            strong: (chunks) => <span className="font-semibold text-foreground">{chunks}</span>,
          })}
        </p>
      </div>

      <div className="mx-auto max-w-2xl space-y-6">
        <section className="space-y-3 rounded-2xl border bg-card p-6 text-sm">
          <h2 className="text-lg font-semibold">{t('orderDetails.shippingTitle')}</h2>
          <div className="space-y-1 text-muted-foreground">
            <p className="font-medium text-foreground">
              {address.receiverName} • {address.phone}
            </p>
            <p>{[address.addressLine1, address.addressLine2].filter(Boolean).join(', ')}</p>
            <p>
              {address.city}, {address.province} {address.postalCode}
            </p>
          </div>
        </section>

        {method ? (
          <section className="space-y-2 rounded-2xl border bg-card p-6 text-sm">
            <h2 className="text-lg font-semibold">{t('orderDetails.paymentTitle')}</h2>
            <p className="text-muted-foreground">{method}</p>
          </section>
        ) : null}

        <OrderSummary totals={order.pricing} />

        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link href={orderHref}>
              {isUnpaid ? t('success.continuePayment') : t('success.viewOrder')}
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/products">{t('success.shopAgain')}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
