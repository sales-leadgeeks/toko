'use client';

import { useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import type { AdminProductStatus, AdminStockStatus } from '@/entities/admin/types';
import { cn } from '@/lib/utils';

const PRODUCT_STATUS_CLASSES: Record<AdminProductStatus, string> = {
  published: 'bg-success-soft text-success border-success-line',
  draft: 'bg-muted text-muted-foreground',
  archived: 'bg-muted text-muted-foreground border-border',
};

const STOCK_STATUS_CLASSES: Record<AdminStockStatus, string> = {
  in: 'bg-success-soft text-success border-success-line',
  low: 'bg-warning-soft text-warning border-warning-line',
  out: 'bg-danger-soft text-danger border-danger-line',
};

export function ProductStatusBadge({ status }: { status: AdminProductStatus }) {
  const t = useTranslations('admin.catalog.status');
  return (
    <Badge
      variant="outline"
      className={cn('whitespace-nowrap font-medium', PRODUCT_STATUS_CLASSES[status])}
      data-testid="product-status-badge"
      data-status={status}
    >
      {t(status)}
    </Badge>
  );
}

/** Stock level from the API classification; `children` replaces the default label. */
export function StockStatusBadge({
  status,
  children,
}: {
  status: AdminStockStatus;
  children?: React.ReactNode;
}) {
  const t = useTranslations('admin.catalog.stockStatus');
  return (
    <Badge
      variant="outline"
      className={cn('whitespace-nowrap font-medium', STOCK_STATUS_CLASSES[status])}
      data-testid="stock-status-badge"
      data-stock-status={status}
    >
      {children ?? t(status)}
    </Badge>
  );
}
