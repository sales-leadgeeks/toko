'use client';

import { XCircle } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useEffect } from 'react';

import { OrderSummary } from '../_components/OrderSummary';
import { getOrderIdParam, paymentOutcomeLabel } from '../_lib/payment-status';

import { CustomerGuard } from '@/components/customer-guard';
import { Button } from '@/components/ui/button';
import { useOrderQuery } from '@/entities/orders/api/hooks';
import { orderReference } from '@/entities/orders/reference';
import { orderSupportHref } from '@/entities/orders/support-link';
import { useIsRefundDue } from '@/entities/payment/ui/RefundDueNotice';
import { EmptyState } from '@/shared/ui/EmptyState';
import { OrderTrackingSkeleton } from '@/shared/ui/skeletons/OrderTrackingSkeleton';

export default function CheckoutFailedPage() {
  return (
    <Suspense fallback={<OrderTrackingSkeleton />}>
      <CustomerGuard>
        <CheckoutFailedContent />
      </CustomerGuard>
    </Suspense>
  );
}

function CheckoutFailedContent() {
  const t = useTranslations('checkout');
  const searchParams = useSearchParams();
  const orderId = getOrderIdParam(searchParams);
  const status = searchParams.get('status');
  const { data: order, isLoading } = useOrderQuery(orderId);
  const isRefundDue = useIsRefundDue(order);
  const router = useRouter();

  const orderStatus = order?.status.toLowerCase();
  const isStopped = orderStatus === 'cancelled' || orderStatus === 'expired';
  // Paid after all, for example in the banking app while this page was open.
  const isPaid = orderStatus !== undefined && orderStatus !== 'pending_payment' && !isStopped;

  useEffect(() => {
    if (isPaid) router.replace(`/checkout/success?orderId=${encodeURIComponent(orderId)}` as Route);
  }, [isPaid, orderId, router]);

  if (!orderId) {
    return (
      <EmptyState
        title={t('failed.missing.title')}
        description={t('failed.missing.description')}
        cta={{ label: t('failed.missing.action'), href: '/account/orders' }}
        headingLevel={1}
      />
    );
  }

  if (isLoading || isPaid) return <OrderTrackingSkeleton />;

  // An expired or cancelled order cannot be paid again; without the order, let the API decide.
  const canRetry = !isStopped;
  const reference = order ? orderReference(order) : orderId.slice(0, 8).toUpperCase();
  const statusLabel = paymentOutcomeLabel(t, status);
  const strong = (chunks: React.ReactNode) => (
    <span className="font-semibold text-foreground">{chunks}</span>
  );

  return (
    <div className="space-y-8">
      <div className="space-y-2 text-center">
        <XCircle className="mx-auto h-14 w-14 text-danger" aria-hidden="true" />
        <h1 className="text-3xl font-bold">{t('failed.title')}</h1>
        <p className="text-muted-foreground">
          {statusLabel
            ? t.rich('failed.status', { number: reference, status: statusLabel, strong })
            : t.rich('failed.statusUnknown', { number: reference, strong })}
        </p>
      </div>

      <div className="mx-auto max-w-2xl space-y-6">
        <section className="rounded-2xl border bg-card p-6 text-sm">
          <h2 className="text-lg font-semibold">{t('failed.whatToDo')}</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            {canRetry ? (
              <>
                <li>{t('failed.tips.retry')}</li>
                <li>{t('failed.tips.balance')}</li>
              </>
            ) : (
              <li>{t(isRefundDue ? 'review.payment.refundPending' : 'failed.tips.reorder')}</li>
            )}
            <li>{t('failed.tips.support')}</li>
          </ul>
        </section>

        {order ? <OrderSummary totals={order.pricing} /> : null}

        <div className="flex flex-wrap justify-center gap-3">
          {canRetry ? (
            <Button asChild size="lg">
              <Link href={`/checkout/review?orderId=${encodeURIComponent(orderId)}`}>
                {t('failed.retry')}
              </Link>
            </Button>
          ) : null}
          <Button asChild variant={canRetry ? 'outline' : 'default'} size="lg">
            <Link href={`/order/confirmation/${encodeURIComponent(orderId)}`}>
              {t('success.viewOrder')}
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link
              href={orderSupportHref(orderId, t('review.supportSubject', { number: reference }))}
            >
              {t('failed.help')}
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
