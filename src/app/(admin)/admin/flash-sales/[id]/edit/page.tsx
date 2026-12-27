'use client';

import Link from 'next/link';
import { notFound, useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { AdminError, AdminLoading, AdminPageHeader } from '@/components/admin/admin-ui';
import { FLASH_SALE_STATUSES, FlashSaleForm } from '@/components/admin/flash-sales/flash-sale-form';
import { FlashSaleStateBadge } from '@/components/admin/flash-sales/flash-sale-state-badge';
import { Button } from '@/components/ui/button';
import { flashSaleApiError, flashSaleToForm } from '@/entities/admin/flash-sale-form';
import {
  useAdminFlashSale,
  useUpdateAdminFlashSale,
  useUpdateAdminFlashSaleStatus,
} from '@/entities/admin/hooks';
import type { AdminFlashSale, AdminFlashSaleStatus } from '@/entities/admin/types';
import { ApiClientError } from '@/lib/api/apiClient';
import { useToast } from '@/shared/ui/toast';

/** Saves the status on its own, without the other edits in the form. */
function StatusControl({ sale }: { sale: AdminFlashSale }) {
  const t = useTranslations('admin.flashSales');
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();
  const updateStatus = useUpdateAdminFlashSaleStatus();

  const change = async (status: AdminFlashSaleStatus) => {
    try {
      await updateStatus.mutateAsync({ id: sale.id, status });
      toast({
        title: t('toast.statusUpdated'),
        description: t('toast.statusChange', { name: sale.name, status: t(`status.${status}`) }),
        variant: 'success',
      });
    } catch (error) {
      const refused = flashSaleApiError(error);
      toast({
        title: t('toast.statusFailed'),
        description: refused
          ? t(`apiErrors.${refused}`)
          : adminErrorMessage(error, t('toast.statusFailed')),
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="space-y-3 border-t pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-medium">{t('edit.currentStatus')}</h3>
        <FlashSaleStateBadge sale={sale} />
      </div>
      <div role="group" aria-label={t('edit.changeStatus')} className="flex flex-wrap gap-2">
        {FLASH_SALE_STATUSES.map((status) => (
          <Button
            key={status}
            type="button"
            size="sm"
            variant={sale.status === status ? 'default' : 'outline'}
            aria-pressed={sale.status === status}
            disabled={updateStatus.isPending}
            onClick={() => sale.status !== status && void change(status)}
          >
            {t(`status.${status}`)}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{t('edit.statusHint')}</p>
    </div>
  );
}

export default function FlashSaleEditPage() {
  const t = useTranslations('admin.flashSales');
  const tCommon = useTranslations('admin.common');
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const query = useAdminFlashSale(id);
  const updateFlashSale = useUpdateAdminFlashSale();
  const sale = query.data;

  if (query.error instanceof ApiClientError && query.error.status === 404) notFound();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('edit.title')}
        description={sale?.name ?? t('edit.description')}
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/flash-sales">{t('edit.backToList')}</Link>
          </Button>
        }
      />
      {!query.isFetchedAfterMount ? (
        <AdminLoading label={t('loading')} />
      ) : query.isError && !sale ? (
        <AdminError error={query.error} onRetry={() => void query.refetch()} />
      ) : sale ? (
        <FlashSaleForm
          // A saved item set comes back with ids for new items; start again from it.
          key={sale.items.map((item) => item.id).join()}
          initial={flashSaleToForm(sale)}
          status={sale.status}
          statusControl={<StatusControl sale={sale} />}
          saving={updateFlashSale.isPending}
          submitLabel={t('edit.submit')}
          submittingLabel={tCommon('saving')}
          failedMessage={t('toast.updateFailed')}
          onSubmit={async (input) => {
            await updateFlashSale.mutateAsync({ id: sale.id, data: input });
            toast({ title: t('toast.updated'), description: input.name, variant: 'success' });
          }}
          onCancel={() => router.push('/admin/flash-sales')}
        />
      ) : null}
    </div>
  );
}
