import { useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import { flashSaleState, type FlashSaleState } from '@/entities/admin/flash-sale-form';
import type { AdminFlashSale } from '@/entities/admin/types';
import { cn } from '@/lib/utils';

const STATE_CLASSES: Record<FlashSaleState, string> = {
  draft: 'bg-muted text-muted-foreground',
  upcoming: 'border-blue-200 bg-blue-100 text-blue-800',
  live: 'border-green-200 bg-green-100 text-green-800',
  ended: 'bg-muted text-muted-foreground',
};

/** What customers see now, from the stored status and the campaign's window. */
export function FlashSaleStateBadge({
  sale,
}: {
  sale: Pick<AdminFlashSale, 'status' | 'startsAt' | 'endsAt'>;
}) {
  const t = useTranslations('admin.flashSales.state');
  const state = flashSaleState(sale);
  return (
    <Badge
      variant="outline"
      className={cn('font-medium', STATE_CLASSES[state])}
      data-testid="flash-sale-state"
      data-state={state}
    >
      {t(state)}
    </Badge>
  );
}
