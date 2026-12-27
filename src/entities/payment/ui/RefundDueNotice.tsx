'use client';

import { useTranslations } from 'next-intl';

import { usePaymentStatusQuery } from '../api/hooks';

import { cn } from '@/lib/utils';

interface PaidOrder {
  id: string;
  status: string;
  payment?: { status?: string } | null;
}

/**
 * Whether the customer paid for an order that can no longer be fulfilled and gets the money back.
 * The order itself says "paid" also after a refund, so the payment is asked.
 */
export function useIsRefundDue(order: PaidOrder | undefined): boolean {
  const isStopped = ['cancelled', 'expired'].includes(order?.status.toLowerCase() ?? '');
  const isPossible = isStopped && order?.payment?.status?.toLowerCase() === 'paid';
  const { data } = usePaymentStatusQuery(order?.id ?? '', { enabled: isPossible });
  return isPossible && data?.status === 'REFUND_PENDING';
}

/** The order calls a refunded payment "failed", so the payment is asked about that as well. */
export function useIsRefunded(order: PaidOrder | undefined): boolean {
  const isPossible = order?.payment?.status?.toLowerCase() === 'failed';
  const { data } = usePaymentStatusQuery(order?.id ?? '', { enabled: isPossible });
  return isPossible && data?.status === 'REFUNDED';
}

/** Says so; renders nothing for any other order. */
export function RefundDueNotice({ order, className }: { order: PaidOrder; className?: string }) {
  const t = useTranslations('checkout.review.payment');
  if (!useIsRefundDue(order)) return null;
  return (
    <p
      className={cn(
        'rounded-lg border border-warning-line bg-warning-soft p-4 text-sm text-warning',
        className,
      )}
    >
      {t('refundPending')}
    </p>
  );
}
