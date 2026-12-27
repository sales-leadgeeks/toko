'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { AdminPageHeader } from '@/components/admin/admin-ui';
import { FlashSaleForm } from '@/components/admin/flash-sales/flash-sale-form';
import { EMPTY_FLASH_SALE_FORM } from '@/entities/admin/flash-sale-form';
import { useCreateAdminFlashSale } from '@/entities/admin/hooks';
import { useToast } from '@/shared/ui/toast';

export default function FlashSaleNewPage() {
  const t = useTranslations('admin.flashSales');
  const router = useRouter();
  const { toast } = useToast();
  const createFlashSale = useCreateAdminFlashSale();

  return (
    <div className="space-y-6">
      <AdminPageHeader title={t('new.title')} description={t('new.description')} />
      <FlashSaleForm
        initial={EMPTY_FLASH_SALE_FORM}
        saving={createFlashSale.isPending}
        submitLabel={t('new.submit')}
        submittingLabel={t('new.submitting')}
        failedMessage={t('toast.createFailed')}
        onSubmit={async (input) => {
          const { id } = await createFlashSale.mutateAsync(input);
          toast({ title: t('toast.created'), description: input.name, variant: 'success' });
          router.push(`/admin/flash-sales/${id}/edit`);
        }}
        onCancel={() => router.push('/admin/flash-sales')}
      />
    </div>
  );
}
