import { useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/** `payment_status` values of the API. */
const PAYMENT_CLASSES: Record<string, string> = {
  PAID: 'border-success-line bg-success-soft text-success',
  PENDING: 'border-warning-line bg-warning-soft text-warning',
  FAILED: 'border-danger-line bg-danger-soft text-danger',
  EXPIRED: 'border-danger-line bg-danger-soft text-danger',
  REFUNDED: 'border-info-line bg-info-soft text-info',
  PARTIALLY_REFUNDED: 'border-info-line bg-info-soft text-info',
};

/** An empty status means the order has no payment yet. */
export function PaymentStatusBadge({ status }: { status: string }) {
  const t = useTranslations('admin.orders.payment');
  const key = status || 'none';
  return (
    <Badge
      variant="outline"
      className={cn(
        'whitespace-nowrap font-medium',
        PAYMENT_CLASSES[status] ?? 'bg-muted text-muted-foreground',
      )}
      data-testid="payment-status-badge"
      data-status={key}
    >
      {t.has(key as never) ? t(key as never) : t('unknown')}
    </Badge>
  );
}
