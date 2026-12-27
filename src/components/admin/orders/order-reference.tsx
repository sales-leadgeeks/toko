import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { orderDetailHref } from '@/entities/admin/order-list-params';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { cn } from '@/lib/utils';

/**
 * "Order ORD-…" linking to the order's details. Lists that only know the order's UUID pass no
 * number and get a short reference instead; the full UUID is never shown.
 */
export function OrderReference({
  orderId,
  orderNumber,
  className,
}: {
  orderId: string;
  orderNumber?: string | null;
  className?: string;
}) {
  const t = useTranslations('admin.orders');
  const label = t('reference', { order: orderNumber ?? shortOrderId(orderId) });
  if (!useAdminAccess().can('orders:read')) return <span className={className}>{label}</span>;
  return (
    <Link
      href={orderDetailHref(orderId) as Parameters<typeof Link>[0]['href']}
      className={cn('underline-offset-4 hover:underline', className)}
    >
      {label}
    </Link>
  );
}

export function shortOrderId(orderId: string): string {
  return `#${orderId.slice(0, 8).toUpperCase()}`;
}
