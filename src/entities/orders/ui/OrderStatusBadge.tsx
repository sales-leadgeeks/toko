'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { humanizeStatus, orderStatusLabel } from '@/shared/i18n/status';

const TONES = {
  waiting: 'bg-warning-soft text-warning',
  progress: 'bg-info-soft text-info',
  done: 'bg-success-soft text-success',
  stopped: 'bg-danger-soft text-danger',
  unknown: 'bg-muted text-foreground',
} as const;

const STATUS_TONES: Record<string, keyof typeof TONES> = {
  pending_payment: 'waiting',
  paid: 'progress',
  packed: 'progress',
  shipped: 'progress',
  out_for_delivery: 'progress',
  delivered: 'done',
  cancelled: 'stopped',
  expired: 'stopped',
  failed: 'stopped',
};

export function OrderStatusBadge({ status, className }: { status: string; className?: string }) {
  const t = useTranslations('account');
  return (
    <span
      className={cn(
        'inline-flex w-fit shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold',
        TONES[STATUS_TONES[status.toLowerCase()] ?? 'unknown'],
        className,
      )}
    >
      {orderStatusLabel(t, status) ?? humanizeStatus(status)}
    </span>
  );
}
