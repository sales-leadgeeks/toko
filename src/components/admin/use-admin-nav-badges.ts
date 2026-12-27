import { useTranslations } from 'next-intl';

import type { AdminNavBadges } from '@/components/admin/admin-nav';
import { useAdminProducts, useAdminRefundNeededPayments } from '@/entities/admin/hooks';
import { useAdminAccess } from '@/entities/admin/use-admin-access';

/**
 * Counts of work waiting: products low on stock and payments to refund. Each is
 * the `totalItems` of a one-row list request, sent only when the role may read
 * it. A failed count shows nothing; the page itself reports the error.
 */
export function useAdminNavBadges(): AdminNavBadges {
  const t = useTranslations('admin.nav.badges');
  const access = useAdminAccess();
  const lowStock = useAdminProducts(
    { stockStatus: 'low', page: 1, limit: 1 },
    { enabled: access.can('catalog:read') && access.can('inventory:read') },
  );
  const refunds = useAdminRefundNeededPayments(
    { page: 1, limit: 1 },
    { enabled: access.can('refunds:write') },
  );
  const lowStockCount = lowStock.data?.pagination.totalItems ?? 0;
  const refundCount = refunds.data?.pagination.totalItems ?? 0;

  return {
    inventory: { count: lowStockCount, label: t('lowStock', { count: lowStockCount }) },
    refunds: { count: refundCount, label: t('refunds', { count: refundCount }) },
  };
}
