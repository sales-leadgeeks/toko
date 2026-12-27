'use client';

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { AdminError, AdminLoading, AdminPageHeader } from '@/components/admin/admin-ui';
import { productToFormValues, ProductForm } from '@/components/admin/product-form';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/entities/admin/api';
import { catalogSaveError, createdProductId, mayBeSaved } from '@/entities/admin/catalog-errors';
import {
  useAdminBrands,
  useAdminCategories,
  useCreateAdminProduct,
  useUpdateAdminProduct,
} from '@/entities/admin/hooks';
import type { AdminProductInput } from '@/entities/admin/types';
import { useToast } from '@/shared/ui/toast';

export default function NewProductPage() {
  const router = useRouter();
  const t = useTranslations('admin.products');
  const tCommon = useTranslations('admin.common');
  const tErrors = useTranslations('admin.catalog.saveErrors');
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();
  const createProduct = useCreateAdminProduct();
  const updateProduct = useUpdateAdminProduct();
  /** Set when the product was created without some of its variants; saving then completes it. */
  const [createdId, setCreatedId] = useState<string | null>(null);
  // The form's category/brand pickers share these queries; gate the form on them.
  const categories = useAdminCategories();
  const brands = useAdminBrands();
  // A failed refresh keeps the lists, and with them the form that is being filled in.
  const taxonomyError =
    (categories.data === undefined ? categories.error : null) ??
    (brands.data === undefined ? brands.error : null);
  const retryTaxonomy = () => {
    if (categories.isError) void categories.refetch();
    if (brands.isError) void brands.refetch();
  };

  /** The form goes on from what is stored. Without that answer, the edit page reads it again. */
  const continueWith = async (id: string) => {
    try {
      return productToFormValues(await adminApi.getProduct(id));
    } catch {
      router.replace(`/admin/products/${id}/edit` as never);
      return false;
    }
  };

  const handleSubmit = async (input: AdminProductInput) => {
    try {
      if (createdId) await updateProduct.mutateAsync({ id: createdId, data: input });
      else await createProduct.mutateAsync(input);
      toast({ title: t('toast.created'), description: input.title, variant: 'success' });
      router.push('/admin/products' as never);
      return true;
    } catch (error) {
      const partial = createdProductId(error);
      if (partial) {
        // The product exists; creating it again would fail on its slug.
        setCreatedId(partial);
        toast({
          title: t('toast.createdPartly'),
          description: t('toast.createdPartlyHint'),
          variant: 'destructive',
        });
        return continueWith(partial);
      }
      if (!createdId && mayBeSaved(error)) {
        toast({
          title: t('toast.createFailed'),
          description: t('toast.createMayBeSaved'),
          variant: 'destructive',
          duration: Infinity,
        });
        return false;
      }
      const refused = catalogSaveError(error);
      toast({
        title: t('toast.createFailed'),
        description: refused ? tErrors(refused) : adminErrorMessage(error, tCommon('unknownError')),
        variant: 'destructive',
      });
      if (!createdId) return false;
      // Without an answer the form stays as it is, with everything that was typed.
      return adminApi.getProduct(createdId).then(productToFormValues, () => false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href={'/admin/products' as never} aria-label={t('back')}>
            <ChevronLeft className="h-4 w-4" />
          </Link>
        </Button>
        <AdminPageHeader title={t('new.title')} description={t('new.description')} />
      </div>

      {categories.isPending || brands.isPending ? (
        <AdminLoading />
      ) : taxonomyError ? (
        <AdminError error={taxonomyError} onRetry={retryTaxonomy} />
      ) : (
        <ProductForm
          submitLabel={t('new.submit')}
          saving={createProduct.isPending || updateProduct.isPending}
          onSubmit={handleSubmit}
          onError={(message) => toast({ title: message, variant: 'destructive' })}
          onCancel={() => router.push('/admin/products' as never)}
        />
      )}
    </div>
  );
}
