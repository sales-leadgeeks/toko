'use client';

import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState, type ReactNode } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { ProductPickerDialog } from '@/components/admin/flash-sales/product-picker-dialog';
import { AdminField, AdminFormError, focusFirstInvalid } from '@/components/admin/form-field';
import { UnsavedChangesDialog } from '@/components/admin/unsaved-changes-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  flashSaleApiError,
  flashSaleChanges,
  flashSaleFormToInput,
  productToFlashSaleItem,
  validateFlashSaleForm,
  type FlashSaleForm as FormValues,
  type FlashSaleFormErrors,
  type FlashSaleItemForm,
} from '@/entities/admin/flash-sale-form';
import { checkSchedule } from '@/entities/admin/schedule';
import { slugify } from '@/entities/admin/slug';
import type { AdminFlashSaleStatus, AdminFlashSaleUpdateInput } from '@/entities/admin/types';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import { isFormDirty, useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';

export const FLASH_SALE_STATUSES: AdminFlashSaleStatus[] = [
  'DRAFT',
  'SCHEDULED',
  'ACTIVE',
  'ENDED',
];

/**
 * The create and edit form. `status` belongs to the caller when `statusControl` is given: the edit
 * page saves a status change straight away, apart from this form.
 */
export function FlashSaleForm({
  initial,
  status,
  statusControl,
  saving,
  submitLabel,
  submittingLabel,
  failedMessage,
  onSubmit,
  onCancel,
}: {
  initial: FormValues;
  status?: AdminFlashSaleStatus;
  statusControl?: ReactNode;
  saving: boolean;
  submitLabel: string;
  submittingLabel: string;
  failedMessage: string;
  /** Rejects with the API error, which is then shown in the form. */
  onSubmit: (
    input: ReturnType<typeof flashSaleFormToInput>,
    changes: AdminFlashSaleUpdateInput,
    /** What the changes were made to. */
    loaded: FormValues,
  ) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useTranslations('admin.flashSales');
  const tCommon = useTranslations('admin.common');
  const { currency } = useAdminFormat();
  const adminErrorMessage = useAdminErrorMessage();
  const [form, setForm] = useState<FormValues>(initial);
  /** Values last saved; the unsaved-changes guard compares against them. */
  const [baseline, setBaseline] = useState<FormValues>(initial);
  const [slugTouched, setSlugTouched] = useState(false);
  const [errors, setErrors] = useState<FlashSaleFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const values: FormValues = status ? { ...form, status } : form;
  const guard = useUnsavedChangesGuard(
    isFormDirty({ ...form, status: null }, { ...baseline, status: null }) ||
      (!status && form.status !== baseline.status),
  );

  const patch = (change: Partial<FormValues>, cleared: (keyof FlashSaleFormErrors)[]) => {
    setForm((current) => ({ ...current, ...change }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of cleared) delete next[key];
      return next;
    });
  };

  const updateItem = (index: number, field: 'salePrice' | 'stockLimit', value: string) => {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, i) => (i === index ? { ...item, [field]: value } : item)),
    }));
    setErrors((current) => ({
      ...current,
      itemFields: {
        ...current.itemFields,
        [index]: { ...current.itemFields?.[index], [field]: undefined },
      },
    }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);
    const found = validateFlashSaleForm(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }
    const submitted = form;
    try {
      await onSubmit(flashSaleFormToInput(values), flashSaleChanges(values, baseline), baseline);
      setBaseline(submitted);
    } catch (error) {
      const refused = flashSaleApiError(error);
      setFormError(refused ? t(`apiErrors.${refused}`) : adminErrorMessage(error, failedMessage));
    }
  };

  const { endIsPast } = checkSchedule(form.startsAt, form.endsAt);

  const itemRow = (item: FlashSaleItemForm, index: number) => {
    const itemErrors = errors.itemFields?.[index];
    return (
      <li key={item.productId} className="rounded-lg border p-4" data-testid="flash-sale-item">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium">{item.title}</p>
            <p className="text-xs text-muted-foreground">
              {t('form.normalPrice', { price: currency(item.originalPrice) })}
              {item.soldCount > 0 ? ` · ${t('form.sold', { count: item.soldCount })}` : ''}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('form.removeItem', { title: item.title })}
            // The API refuses to drop an item that has sales.
            disabled={item.soldCount > 0}
            onClick={() => {
              patch({ items: form.items.filter((_, i) => i !== index) }, ['itemFields']);
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <AdminField
            id={`fs-item-sale-price-${index}`}
            label={t('form.salePrice')}
            error={itemErrors?.salePrice ? t(`form.errors.${itemErrors.salePrice}`) : null}
          >
            {(control) => (
              <Input
                {...control}
                type="number"
                min={1}
                value={item.salePrice}
                onChange={(event) => updateItem(index, 'salePrice', event.target.value)}
              />
            )}
          </AdminField>
          <AdminField
            id={`fs-item-stock-limit-${index}`}
            label={t('form.stockLimit')}
            hint={t('form.stockLimitHint')}
            error={itemErrors?.stockLimit ? t(`form.errors.${itemErrors.stockLimit}`) : null}
          >
            {(control) => (
              <Input
                {...control}
                type="number"
                min={1}
                value={item.stockLimit}
                placeholder={t('form.stockLimitPlaceholder')}
                onChange={(event) => updateItem(index, 'stockLimit', event.target.value)}
              />
            )}
          </AdminField>
        </div>
      </li>
    );
  };

  return (
    <>
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6">
        <AdminFormError message={formError} />
        {/* The form starts again from the stored sale after a save, so nothing is typed meanwhile. */}
        <fieldset disabled={saving} className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle as="h2">{t('form.details')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <AdminField
                  id="fs-name"
                  label={t('form.name')}
                  error={errors.name ? t(`form.errors.${errors.name}`) : null}
                >
                  {(control) => (
                    <Input
                      {...control}
                      value={form.name}
                      onChange={(event) => {
                        const name = event.target.value;
                        patch(slugTouched ? { name } : { name, slug: slugify(name) }, [
                          'name',
                          'slug',
                        ]);
                      }}
                      placeholder={t('form.namePlaceholder')}
                    />
                  )}
                </AdminField>
                <AdminField
                  id="fs-slug"
                  label={t('form.slug')}
                  error={errors.slug ? t(`form.errors.${errors.slug}`) : null}
                >
                  {(control) => (
                    <Input
                      {...control}
                      value={form.slug}
                      onChange={(event) => {
                        setSlugTouched(true);
                        patch({ slug: event.target.value }, ['slug']);
                      }}
                      placeholder={t('form.slugPlaceholder')}
                    />
                  )}
                </AdminField>
                <AdminField
                  id="fs-starts-at"
                  label={t('form.startsAt')}
                  hint={t('form.wibHint')}
                  error={errors.startsAt ? t(`form.errors.${errors.startsAt}`) : null}
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="datetime-local"
                      value={form.startsAt}
                      onChange={(event) =>
                        patch({ startsAt: event.target.value }, ['startsAt', 'endsAt'])
                      }
                    />
                  )}
                </AdminField>
                <AdminField
                  id="fs-ends-at"
                  label={t('form.endsAt')}
                  hint={t('form.wibHint')}
                  error={errors.endsAt ? t(`form.errors.${errors.endsAt}`) : null}
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="datetime-local"
                      value={form.endsAt}
                      onChange={(event) => patch({ endsAt: event.target.value }, ['endsAt'])}
                    />
                  )}
                </AdminField>
                {statusControl ? null : (
                  <AdminField id="fs-status" label={tCommon('status')} hint={t('form.statusHint')}>
                    {(control) => (
                      <Select
                        value={form.status}
                        onValueChange={(value) =>
                          patch({ status: value as AdminFlashSaleStatus }, ['endsAt'])
                        }
                      >
                        <SelectTrigger {...control}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {FLASH_SALE_STATUSES.map((option) => (
                            <SelectItem key={option} value={option}>
                              {t(`status.${option}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </AdminField>
                )}
              </div>
              {endIsPast && !errors.endsAt ? (
                <p
                  role="status"
                  className="rounded-md border border-warning-line bg-warning-soft p-3 text-sm text-warning"
                  data-testid="schedule-past-warning"
                >
                  {t('form.endIsPast')}
                </p>
              ) : null}
              {statusControl}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <CardTitle as="h2">{t('form.items')}</CardTitle>
              <Button type="button" variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
                <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                {t('form.addProduct')}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {errors.items ? (
                <p role="alert" className="text-sm text-destructive">
                  {t(`form.errors.${errors.items}`)}
                </p>
              ) : null}
              {form.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('form.noItems')}</p>
              ) : (
                <ul className="space-y-4">{form.items.map(itemRow)}</ul>
              )}
            </CardContent>
          </Card>
        </fieldset>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={saving}>
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="mr-2 h-4 w-4" aria-hidden="true" />
            )}
            {saving ? submittingLabel : submitLabel}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => guard.confirmNavigation(onCancel)}
            disabled={saving}
          >
            {tCommon('cancel')}
          </Button>
        </div>
      </form>

      {pickerOpen ? (
        <ProductPickerDialog
          selectedIds={new Set(form.items.map((item) => item.productId))}
          onAdd={(product) => {
            setForm((current) =>
              current.items.some((item) => item.productId === product.id)
                ? current
                : { ...current, items: [...current.items, productToFlashSaleItem(product)] },
            );
            setErrors((current) => ({ ...current, items: undefined }));
          }}
          onClose={() => setPickerOpen(false)}
        />
      ) : null}
      <UnsavedChangesDialog guard={guard} />
    </>
  );
}
