/** @jsxImportSource react */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useCallback, useEffect, useId, useMemo, useState } from 'react';

import { MobileTotalBar } from '../_components/MobileTotalBar';
import { OrderSummary } from '../_components/OrderSummary';
import { OrderSummarySkeleton } from '../_components/Skeletons';
import { getPayNowRuleMessageKey } from '../_lib/checkout';
import { paymentOutcomeLabel } from '../_lib/payment-status';

import { PaymentInstructionsPanel } from './_components/PaymentInstructionsPanel';
import { PaymentStatusWatcher } from './_components/PaymentStatusWatcher';
import { ReviewPageSkeleton } from './_components/ReviewPageSkeleton';
import {
  PaymentMethodPanel,
  PaymentStatusErrorAlert,
  ReviewAddressSection,
  ReviewHeader,
} from './_components/ReviewSections';
import { formatCountdown } from './_lib/countdown';
import { formatDraftAddressLines } from './_lib/summary';

import { CustomerGuard } from '@/components/customer-guard';
import { Button } from '@/components/ui/button';
import { useCartQuery } from '@/entities/cart/hooks';
import type { ApiError } from '@/entities/checkout/api/client';
import type { OrderDraft } from '@/entities/checkout/api/hooks';
import { loadOrderDraft } from '@/entities/checkout/utils/draftStorage';
import { useOrderQuery } from '@/entities/orders/api/hooks';
import { orderReference } from '@/entities/orders/reference';
import { orderSupportHref } from '@/entities/orders/support-link';
import {
  paymentIntentConflictKey,
  useCreatePaymentIntentMutation,
} from '@/entities/payment/api/hooks';
import type { PaymentCreateBody, PaymentIntent, PaymentStatus } from '@/entities/payment/schemas';
import { useIsRefundDue } from '@/entities/payment/ui/RefundDueNotice';
import { queryKeys } from '@/lib/api/queryKeys';
import { paymentApi } from '@/lib/api/services/payment';
import type { PaymentInstructions } from '@/lib/api/services/payment';
import { getPayNowRule, normalizeDisabledMessage } from '@/shared/lib/disabledRules';
import { useErrorMessage } from '@/shared/lib/error-messages';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useToast } from '@/shared/ui/toast';

export default function CheckoutReviewPage() {
  return (
    <Suspense fallback={<ReviewPageSkeleton />}>
      <CustomerGuard>
        <CheckoutReviewContent />
      </CustomerGuard>
    </Suspense>
  );
}

function CheckoutReviewContent() {
  const t = useTranslations('checkout');
  const errorMessage = useErrorMessage();
  const searchParams = useSearchParams();
  const router = useRouter();
  const orderId = searchParams.get('orderId') ?? '';

  const [orderDraft, setOrderDraft] = useState<OrderDraft | null>(null);
  const [paymentIntent, setPaymentIntent] = useState<PaymentIntent | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [failedStatus, setFailedStatus] = useState<PaymentStatus['status'] | null>(null);
  const [paymentConflict, setPaymentConflict] = useState(false);
  const [refundPending, setRefundPending] = useState(false);
  const [watcherActive, setWatcherActive] = useState(false);
  const [manualCheckToken, setManualCheckToken] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [paymentInstructions, setPaymentInstructions] = useState<PaymentInstructions | null>(null);

  const { data: cart } = useCartQuery();
  const queryClient = useQueryClient();
  const createPaymentIntentMutation = useCreatePaymentIntentMutation();
  const { toast: pushToast } = useToast();
  const payNowHintDomId = useId();
  useEffect(() => {
    if (!orderId) {
      return;
    }

    const storedDraft = loadOrderDraft(orderId);
    if (storedDraft) {
      // Draft lives in client-only sessionStorage; reading it post-mount avoids
      // a hydration mismatch, so syncing into state here is intentional.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOrderDraft(storedDraft);
    }
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return;
    void paymentApi
      .getInstructions(orderId)
      .then(setPaymentInstructions)
      .catch(() => setPaymentInstructions(null));
  }, [orderId]);

  useEffect(() => {
    if (!paymentIntent?.expiresAt) {
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [paymentIntent?.expiresAt]);

  // The order has its number, status and stored pricing, also without a saved draft (another tab
  // or device, or "pay again" from the order page). Totals are never computed in the browser.
  const orderQuery = useOrderQuery(orderId);
  const order = orderQuery.data;
  const orderStatus = order?.status.toLowerCase();
  const isRefundDue = useIsRefundDue(order);
  const reference = order ? orderReference(order) : null;
  // The draft fills the page until the order is here; what will be paid is the order's own total.
  const totals = order?.pricing ?? orderDraft?.totals ?? null;
  const supportLink = orderSupportHref(
    orderId,
    t('review.supportSubject', { number: reference ?? orderId.slice(0, 8).toUpperCase() }),
  );

  const canPay = order ? orderStatus === 'pending_payment' : Boolean(orderDraft);
  useEffect(() => {
    // Watch for the payment as soon as the order turns out to be payable; toggling the watcher
    // back off is handled elsewhere.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (orderId && canPay) setWatcherActive(true);
  }, [canPay, orderId]);

  const paymentExpiryTime = paymentIntent?.expiresAt
    ? new Date(paymentIntent.expiresAt).getTime()
    : null;
  const countdownLabel = paymentExpiryTime ? formatCountdown(paymentExpiryTime - now) : null;
  const paymentExpired = paymentExpiryTime !== null && paymentExpiryTime - now <= 0;
  const pendingTooLong = paymentExpiryTime !== null && paymentExpiryTime - now < 15 * 60 * 1000;

  const addressLines = useMemo(() => {
    const address = order?.shippingAddress ?? orderDraft?.address;
    return address ? formatDraftAddressLines(address) : null;
  }, [order?.shippingAddress, orderDraft?.address]);

  const handlePayNow = useCallback(
    async (override?: PaymentCreateBody) => {
      const payload = override ?? {
        orderId,
        channel: 'snap',
      };

      if (!payload.orderId) {
        return;
      }

      setPaymentError(null);
      setPaymentConflict(false);
      setRefundPending(false);
      setStatusError(null);
      setFailedStatus(null);
      setWatcherActive(false);

      try {
        const result = await createPaymentIntentMutation.mutateAsync(payload);
        setPaymentIntent(result);
        // Watch while the customer pays in the other tab.
        setWatcherActive(true);
      } catch (error) {
        const apiError = error as ApiError;
        const code = apiError?.status === 409 ? apiError.error?.code : undefined;
        if (code === 'IDEMPOTENT_REPLAY') {
          setWatcherActive(true);
          return;
        }
        if (code === 'INTENT_IN_PROGRESS') {
          setPaymentError(t('review.errors.intentInProgress'));
          setWatcherActive(true);
          return;
        }
        setPaymentIntent(null);
        const conflictKey = paymentIntentConflictKey(apiError);
        if (conflictKey) {
          setPaymentConflict(true);
          // What became of the order, for the page the message links to.
          void queryClient.invalidateQueries({ queryKey: queryKeys.order(orderId) });
          setPaymentError(t(`paymentConflict.${conflictKey}`));
          return;
        }
        setPaymentError(errorMessage(error, t('review.errors.intentFailed')));
      }
    },
    [createPaymentIntentMutation, errorMessage, orderId, t],
  );

  useEffect(() => {
    createPaymentIntentMutation.registerRetryHandler((variables) => {
      void handlePayNow(variables);
    });

    return () => {
      createPaymentIntentMutation.registerRetryHandler(undefined);
    };
  }, [createPaymentIntentMutation, handlePayNow]);

  const handleOpenPaymentGateway = useCallback(() => {
    if (!paymentIntent) {
      return;
    }

    const targetUrl = paymentIntent.redirectUrl ?? undefined;

    if (targetUrl) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    if (process.env.NODE_ENV !== 'production') {
    }

    setPaymentError(t('review.errors.gatewayUnavailable'));
  }, [paymentIntent, setPaymentError, t]);

  const handleStartWatcher = useCallback(() => {
    setStatusError(null);
    setFailedStatus(null);
    setWatcherActive(true);
    setManualCheckToken((prev) => prev + 1);
  }, []);

  const handleRetryStatus = useCallback(() => {
    // Without the old answer, which would end the new check at once.
    queryClient.removeQueries({ queryKey: queryKeys.paymentStatus(orderId) });
    handleStartWatcher();
  }, [handleStartWatcher, orderId, queryClient]);

  const cartId = orderDraft?.cartId ?? cart?.id ?? null;
  const successRoute = useMemo(() => {
    if (!orderId) {
      return '/checkout/success';
    }

    return `/checkout/success?orderId=${encodeURIComponent(orderId)}` as Route;
  }, [orderId]);

  const payNowRule = normalizeDisabledMessage(
    getPayNowRule({
      hasOrderDraft: canPay,
      hasOrderId: Boolean(orderId),
      isProcessing: createPaymentIntentMutation.isPending,
    }),
  );
  const payNowHintId = payNowRule.disabled ? payNowHintDomId : undefined;

  const handleStatusPaid = useCallback(() => {
    const encodedOrderId = encodeURIComponent(orderId);

    if (cartId) {
      void queryClient.invalidateQueries({ queryKey: ['cart', cartId] });
    }

    void queryClient.invalidateQueries({ queryKey: queryKeys.cart() });
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.order(orderId) });
    setWatcherActive(false);
    pushToast({
      id: `payment-success-${orderId}`,
      title: t('review.toast.paid'),
      variant: 'success',
    });
    router.push(`/checkout/success?orderId=${encodedOrderId}`);
  }, [cartId, orderId, pushToast, queryClient, router, t]);

  const handleStatusRefundPending = useCallback(() => {
    setWatcherActive(false);
    setRefundPending(true);
  }, []);

  const handleStatusFailed = useCallback(
    (status: PaymentStatus['status']) => {
      setWatcherActive(false);
      setFailedStatus(status);
      const label = paymentOutcomeLabel(t, status) ?? status;
      setStatusError(t('review.errors.statusFailed', { status: label }));
      pushToast({
        id: `payment-failed-${orderId}`,
        title: t('review.toast.failedTitle'),
        description: t('review.toast.failedDescription', { status: label }),
        variant: 'destructive',
      });
    },
    [orderId, pushToast, t],
  );

  const handleStatusError = useCallback(
    (message: string) => {
      setWatcherActive(false);
      setStatusError(message);
      pushToast({
        id: `payment-status-error-${orderId}`,
        title: t('review.toast.checkErrorTitle'),
        description: message,
        variant: 'destructive',
      });
    },
    [orderId, pushToast, t],
  );

  if (!orderId) {
    return (
      <EmptyState
        title={t('review.missingOrder.title')}
        description={t('review.missingOrder.description')}
        cta={{ label: t('review.missingOrder.action'), href: '/account/orders' }}
        headingLevel={1}
      />
    );
  }

  // Nothing to pay for an order that is known to be past "waiting for payment".
  const isClosed = !canPay && orderStatus !== undefined;
  const isStopped = orderStatus === 'cancelled' || orderStatus === 'expired';

  const prefetchSuccess = () => {
    if (typeof router.prefetch === 'function') {
      void router.prefetch(successRoute);
    }
  };

  return (
    <div className="space-y-8 pb-[calc(env(safe-area-inset-bottom)+5rem)]">
      <ReviewHeader orderNumber={reference} />
      <div className="grid gap-8 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          {addressLines ? <ReviewAddressSection lines={addressLines} /> : null}

          {isClosed ? (
            <section className="space-y-4 rounded-lg border p-6">
              <p>
                {t(
                  isRefundDue
                    ? 'review.payment.refundPending'
                    : isStopped
                      ? 'review.closed.unpayable'
                      : 'review.closed.paid',
                )}
              </p>
              <Button asChild>
                <Link href={`/order/confirmation/${encodeURIComponent(orderId)}`}>
                  {t('review.closed.viewOrder')}
                </Link>
              </Button>
            </section>
          ) : (
            <PaymentMethodPanel
              isPending={createPaymentIntentMutation.isPending}
              payDisabled={payNowRule.disabled}
              payHintId={payNowHintId}
              payHintMessage={
                payNowRule.disabled
                  ? t(`rules.payNow.${getPayNowRuleMessageKey(payNowRule.reasonCode)}`)
                  : null
              }
              onPayNow={handlePayNow}
              onPrefetch={prefetchSuccess}
              paymentIntent={paymentIntent}
              onOpenGateway={handleOpenPaymentGateway}
              onStartWatcher={handleStartWatcher}
              countdownLabel={countdownLabel}
              paymentExpired={paymentExpired}
              pendingTooLong={pendingTooLong}
              supportLink={supportLink}
              paymentError={paymentError}
              conflictOrderHref={
                paymentConflict
                  ? (`/order/confirmation/${encodeURIComponent(orderId)}` as Route)
                  : undefined
              }
              refundPending={refundPending}
            />
          )}

          {statusError ? (
            <PaymentStatusErrorAlert
              message={statusError}
              orderId={orderId}
              failedStatus={failedStatus}
              onRetry={handleRetryStatus}
            />
          ) : null}

          {paymentInstructions && !isClosed ? (
            <PaymentInstructionsPanel orderId={orderId} instructions={paymentInstructions} />
          ) : null}

          <PaymentStatusWatcher
            orderId={orderId}
            active={watcherActive}
            manualCheckToken={manualCheckToken}
            onPaid={handleStatusPaid}
            onFailed={handleStatusFailed}
            onRefundPending={handleStatusRefundPending}
            onError={handleStatusError}
          />
        </div>
        <aside id="checkout-review-summary" className="lg:sticky lg:top-24">
          {totals ? (
            <OrderSummary totals={totals} />
          ) : orderQuery.isError ? null : (
            <OrderSummarySkeleton />
          )}
        </aside>
      </div>
      {totals ? (
        <MobileTotalBar
          total={totals.total}
          onShowDetails={() => {
            const target = document.getElementById('checkout-review-summary');
            target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        />
      ) : null}
    </div>
  );
}
