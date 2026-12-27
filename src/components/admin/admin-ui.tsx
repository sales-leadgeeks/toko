/**
 * Small shared building blocks for admin pages: page header, load/error states,
 * and status badges shared by orders and vouchers.
 */
'use client';

import { AlertCircle, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ComponentType, ReactNode } from 'react';

import { AdminForbidden, sharedErrorKey } from '@/components/admin/admin-access-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { forbiddenInfo } from '@/entities/admin/access';
import { orderStatusLabel } from '@/entities/admin/format';
import type { AdminOrderStatus } from '@/entities/admin/types';
import { cn } from '@/lib/utils';

export function AdminPageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight outline-none lg:text-3xl">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2" data-testid="admin-page-actions">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export function AdminLoading({ label }: { label?: string }) {
  const t = useTranslations('admin.ui');
  return (
    <div
      className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground"
      role="status"
      data-testid="admin-loading"
    >
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      <span>{label ?? t('loading')}</span>
    </div>
  );
}

/**
 * Load-error state. A 403 from the admin API renders the friendly no-access
 * state instead, since retrying cannot help.
 */
export function AdminError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const forbidden = forbiddenInfo(error);
  if (forbidden) return <AdminForbidden required={forbidden.required} code={forbidden.code} />;
  return <AdminLoadError error={error} onRetry={onRetry} />;
}

function AdminLoadError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = useTranslations('admin.ui');
  const tErrors = useTranslations('errors.api');
  const shared = sharedErrorKey(error);
  const message = shared
    ? tErrors(shared)
    : error instanceof Error && error.message
      ? error.message
      : t('errorFallback');
  return (
    <div
      className="flex flex-col items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-6 py-12 text-center"
      role="alert"
      data-testid="admin-error"
    >
      <AlertCircle className="h-8 w-8 text-destructive" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-medium">{t('errorTitle')}</p>
        <p className="max-w-md text-sm text-muted-foreground">{message}</p>
      </div>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry} data-testid="admin-error-retry">
          {t('retry')}
        </Button>
      ) : null}
    </div>
  );
}

export function AdminEmpty({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div
      className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-12 text-center"
      data-testid="admin-empty"
    >
      <p className="text-sm text-muted-foreground">{message}</p>
      {action}
    </div>
  );
}

/** A headline number; tiles sit two abreast on phones so the list below stays within reach. */
export function AdminStatTile({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ComponentType<{ className?: string; 'aria-hidden'?: 'true' }>;
}) {
  return (
    <Card className="min-w-0">
      <CardContent className="p-4 sm:p-6">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          {Icon ? (
            <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          ) : null}
        </div>
        <p className="mt-2 break-words text-lg font-bold tabular-nums sm:text-2xl">{value}</p>
        {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}

/** "Page X of Y" with previous/next buttons; renders nothing for a single page. */
export function AdminPagination({
  page,
  totalPages,
  onPageChange,
  disabled = false,
  className,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  /** While the next page loads. */
  disabled?: boolean;
  className?: string;
}) {
  const t = useTranslations('admin.common');
  if (totalPages <= 1) return null;
  return (
    <nav
      aria-label={t('pagination')}
      className={cn('mt-4 flex items-center justify-between gap-3', className)}
    >
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {t('pageOf', { page, total: totalPages })}
      </p>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          {t('previous')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled || page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        >
          {t('next')}
        </Button>
      </div>
    </nav>
  );
}

/** Tailwind classes per order status, kept in one place so tables agree. */
const ORDER_STATUS_CLASSES: Record<AdminOrderStatus, string> = {
  PENDING_PAYMENT: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  PAID: 'bg-green-100 text-green-800 border-green-200',
  PACKED: 'bg-blue-100 text-blue-800 border-blue-200',
  SHIPPED: 'bg-purple-100 text-purple-800 border-purple-200',
  OUT_FOR_DELIVERY: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  DELIVERED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  CANCELLED: 'bg-red-100 text-red-800 border-red-200',
  EXPIRED: 'bg-muted text-muted-foreground border-border',
};

export function OrderStatusBadge({ status }: { status: AdminOrderStatus }) {
  const t = useTranslations('admin');
  return (
    <Badge
      variant="outline"
      className={cn('whitespace-nowrap font-medium', ORDER_STATUS_CLASSES[status])}
      data-testid="order-status-badge"
      data-status={status}
    >
      {orderStatusLabel(t, status)}
    </Badge>
  );
}

export function ActiveBadge({ active }: { active: boolean }) {
  const t = useTranslations('admin.ui');
  return (
    <Badge
      variant="outline"
      className={cn(
        'font-medium',
        active ? 'bg-green-100 text-green-800 border-green-200' : 'bg-muted text-muted-foreground',
      )}
    >
      {active ? t('active') : t('inactive')}
    </Badge>
  );
}
