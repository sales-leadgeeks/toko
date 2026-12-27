import { AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { useAdminAccess } from '@/entities/admin/use-admin-access';

/** Says that a paid order will not be fulfilled, and where the money is sent back. */
export function RefundNeededNotice({
  orderNumber,
  action,
}: {
  orderNumber: string;
  /** For example a dismiss button. */
  action?: ReactNode;
}) {
  const t = useTranslations('admin.orders.refundNeeded');
  const canRefund = useAdminAccess().can('refunds:write');
  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-lg border border-warning-line bg-warning-soft p-4 text-sm text-warning sm:flex-row sm:items-center"
      data-testid="refund-needed-notice"
    >
      <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="flex-1">
        <p className="font-medium">{t('title')}</p>
        <p>{t(canRefund ? 'description' : 'descriptionNoAccess', { order: orderNumber })}</p>
      </div>
      <div className="flex gap-2">
        {canRefund ? (
          <Button asChild size="sm" variant="outline" className="text-foreground">
            <Link href="/admin/refunds">{t('open')}</Link>
          </Button>
        ) : null}
        {action}
      </div>
    </div>
  );
}
