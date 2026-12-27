'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { humanizeStatus, orderStatusLabel } from '@/shared/i18n/status';

const TONES = {
  waiting: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  progress: 'bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200',
  done: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200',
  stopped: 'bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200',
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
