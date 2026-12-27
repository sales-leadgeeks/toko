import { useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/** `payment_status` values of the API. */
const PAYMENT_CLASSES: Record<string, string> = {
  PAID: 'border-green-200 bg-green-100 text-green-800',
  PENDING: 'border-yellow-200 bg-yellow-100 text-yellow-800',
  FAILED: 'border-red-200 bg-red-100 text-red-800',
  EXPIRED: 'border-red-200 bg-red-100 text-red-800',
  REFUNDED: 'border-blue-200 bg-blue-100 text-blue-800',
  PARTIALLY_REFUNDED: 'border-blue-200 bg-blue-100 text-blue-800',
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
