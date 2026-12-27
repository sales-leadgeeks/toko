'use client';

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound, useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { AdminError, AdminLoading, AdminPageHeader } from '@/components/admin/admin-ui';
import { ProductForm, productToFormValues } from '@/components/admin/product-form';
import { Button } from '@/components/ui/button';
import { catalogSaveError } from '@/entities/admin/catalog-errors';
import { useAdminProduct, useUpdateAdminProduct } from '@/entities/admin/hooks';
import type { AdminProductInput } from '@/entities/admin/types';
import { ApiClientError } from '@/lib/api/apiClient';
import { useToast } from '@/shared/ui/toast';

export default function EditProductPage() {
  const params = useParams<{ id: string }>();
  const productId = typeof params.id === 'string' ? params.id : undefined;
  const router = useRouter();
  const t = useTranslations('admin.products');
  const tCommon = useTranslations('admin.common');
  const tErrors = useTranslations('admin.catalog.saveErrors');
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();

  const query = useAdminProduct(productId);
  const updateProduct = useUpdateAdminProduct();

  const handleSubmit = async (input: AdminProductInput) => {
    if (!productId) return false;
    try {
      // Nothing changed: nothing to send.
      if (Object.keys(input).length > 0) {
        await updateProduct.mutateAsync({ id: productId, data: input });
      }
      toast({
        title: t('toast.updated'),
        description: input.title ?? query.data?.title,
        variant: 'success',
      });
      router.push('/admin/products' as never);
      return true;
    } catch (error) {
      const refused = catalogSaveError(error);
      toast({
        title: t('toast.updateFailed'),
        description: refused ? tErrors(refused) : adminErrorMessage(error, tCommon('unknownError')),
        variant: 'destructive',
      });
      // Part of it may be saved; the form continues from what is stored.
      const { data: current, isError } = await query.refetch();
      return current && !isError ? productToFormValues(current) : false;
    }
  };

  if (query.error instanceof ApiClientError && query.error.status === 404) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href={'/admin/products' as never} aria-label={t('back')}>
            <ChevronLeft className="h-4 w-4" />
          </Link>
        </Button>
        <AdminPageHeader
          title={t('edit.title')}
          description={query.data ? query.data.title : t('edit.description')}
        />
      </div>

      {/* The form is filled once, so it must not start from an old answer in the cache. */}
      {!query.isFetchedAfterMount ? (
        <AdminLoading label={t('edit.loading')} />
      ) : query.isError && !query.data ? (
        <AdminError error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data ? (
        <ProductForm
          // Remount when the loaded product changes so form state is seeded once.
          key={query.data.id}
          initialValues={productToFormValues(query.data)}
          submitLabel={t('edit.submit')}
          saving={updateProduct.isPending}
          onSubmit={handleSubmit}
          onError={(message) => toast({ title: message, variant: 'destructive' })}
          onCancel={() => router.push('/admin/products' as never)}
        />
      ) : null}
    </div>
  );
}
