'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { AdminField, AdminFormError, focusFirstInvalid } from '@/components/admin/form-field';
import { UnsavedChangesDialog } from '@/components/admin/unsaved-changes-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCreateAdminVoucher, useUpdateAdminVoucher } from '@/entities/admin/hooks';
import { checkSchedule } from '@/entities/admin/schedule';
import type { AdminVoucher, AdminVoucherKind } from '@/entities/admin/types';
import {
  EMPTY_VOUCHER_FORM,
  isVoucherScoped,
  validateVoucherForm,
  voucherApiError,
  voucherFormToInput,
  voucherToForm,
  type VoucherField,
  type VoucherForm,
  type VoucherFormErrors,
} from '@/entities/admin/voucher-form';
import { isFormDirty, useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';
import { useToast } from '@/shared/ui/toast';

/** Create (`voucher: null`) or edit a voucher. Mount it only while open, so each opening starts fresh. */
export function VoucherDialog({
  voucher,
  onClose,
}: {
  voucher: AdminVoucher | null;
  onClose: () => void;
}) {
  const t = useTranslations('admin.vouchers');
  const tCommon = useTranslations('admin.common');
  const adminErrorMessage = useAdminErrorMessage();
  const { toast } = useToast();
  const createVoucher = useCreateAdminVoucher();
  const updateVoucher = useUpdateAdminVoucher();
  const saving = createVoucher.isPending || updateVoucher.isPending;

  const [baseline] = useState<VoucherForm>(() =>
    voucher ? voucherToForm(voucher) : EMPTY_VOUCHER_FORM,
  );
  const [form, setForm] = useState<VoucherForm>(baseline);
  const [errors, setErrors] = useState<VoucherFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const guard = useUnsavedChangesGuard(isFormDirty(form, baseline));

  const set = (field: VoucherField, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    // The message goes away as soon as the field changes; saving checks everything again.
    setErrors((current) => ({ ...current, [field]: undefined }));
  };
  const errorOf = (field: VoucherField) => {
    const key = errors[field];
    return key ? t(`errors.${key}`) : null;
  };
  const { endIsPast } = checkSchedule(form.validFrom, form.validTo);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);
    const found = validateVoucherForm(form, { editing: voucher !== null });
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }
    const input = voucherFormToInput(form, voucher);
    try {
      if (voucher) await updateVoucher.mutateAsync({ code: voucher.code, data: input });
      else await createVoucher.mutateAsync(input);
      toast({
        title: voucher ? t('toast.updated') : t('toast.created'),
        description: input.code,
        variant: 'success',
      });
      onClose();
    } catch (error) {
      const refused = voucherApiError(error, voucher ? 'update' : 'create');
      if (refused === 'codeTaken') {
        setErrors({ code: 'codeTaken' });
        focusFirstInvalid(formRef.current);
        return;
      }
      setFormError(
        refused ? t(`apiErrors.${refused}`) : adminErrorMessage(error, t('toast.saveFailed')),
      );
    }
  };

  const textField = (
    field: Exclude<VoucherField, 'kind'>,
    options: {
      id: string;
      label: string;
      hint?: string;
      inputMode?: 'numeric' | 'decimal';
      placeholder?: string;
      type?: 'datetime-local';
    },
  ) => (
    <AdminField id={options.id} label={options.label} hint={options.hint} error={errorOf(field)}>
      {(control) => (
        <Input
          {...control}
          type={options.type ?? 'text'}
          inputMode={options.inputMode}
          placeholder={options.placeholder}
          value={form[field]}
          autoComplete="off"
          onChange={(event) => set(field, event.target.value)}
        />
      )}
    </AdminField>
  );

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && !saving && guard.confirmNavigation(onClose)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{voucher ? t('edit') : t('create')}</DialogTitle>
            <DialogDescription>{t('form.description')}</DialogDescription>
          </DialogHeader>
          <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
            <AdminFormError message={formError} />
            {voucher && isVoucherScoped(voucher) ? (
              <p className="rounded-md border bg-muted/40 p-3 text-sm" role="note">
                {t('form.scoped')}
              </p>
            ) : null}
            <div className="grid gap-4 md:grid-cols-2">
              <AdminField
                id="voucher-code"
                label={t('form.code')}
                hint={voucher ? t('form.codeLocked') : t('form.codeHint')}
                error={errorOf('code')}
              >
                {(control) => (
                  <Input
                    {...control}
                    value={form.code}
                    disabled={voucher !== null}
                    autoComplete="off"
                    onChange={(event) => set('code', event.target.value.toUpperCase())}
                    placeholder="HEMAT10"
                  />
                )}
              </AdminField>
              <AdminField id="voucher-kind" label={t('form.kind')}>
                {(control) => (
                  <Select
                    value={form.kind}
                    onValueChange={(value) => {
                      setForm((current) => ({ ...current, kind: value as AdminVoucherKind }));
                      setErrors((current) => ({ ...current, amount: undefined }));
                    }}
                  >
                    <SelectTrigger {...control}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percent">{t('form.kindPercent')}</SelectItem>
                      <SelectItem value="fixed_amount">{t('form.kindFixed')}</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </AdminField>
              {form.kind === 'percent'
                ? textField('amount', {
                    id: 'voucher-amount',
                    label: t('form.percentOff'),
                    hint: t('form.percentHint'),
                    inputMode: 'decimal',
                    placeholder: '10',
                  })
                : textField('amount', {
                    id: 'voucher-amount',
                    label: t('form.amountOff'),
                    inputMode: 'numeric',
                    placeholder: '25000',
                  })}
              {textField('minSpend', {
                id: 'voucher-min-spend',
                label: t('form.minSpend'),
                inputMode: 'numeric',
                placeholder: t('form.noMinimum'),
              })}
              {textField('usageLimit', {
                id: 'voucher-usage-limit',
                label: t('form.usageLimit'),
                hint: voucher ? t('form.usedCount', { count: voucher.usedCount }) : undefined,
                inputMode: 'numeric',
                placeholder: t('form.unlimited'),
              })}
              {textField('perUserLimit', {
                id: 'voucher-per-user',
                label: t('form.perUserLimit'),
                hint: t('form.perUserHint'),
                inputMode: 'numeric',
              })}
              {textField('validFrom', {
                id: 'voucher-valid-from',
                label: t('form.validFrom'),
                hint: t('form.validFromHint'),
                type: 'datetime-local',
              })}
              {textField('validTo', {
                id: 'voucher-valid-to',
                label: t('form.validTo'),
                hint: t('form.validToHint'),
                type: 'datetime-local',
              })}
              {textField('priority', {
                id: 'voucher-priority',
                label: t('form.priority'),
                hint: t('form.priorityHint'),
                inputMode: 'numeric',
              })}
            </div>
            {endIsPast ? (
              <p
                role="status"
                className="rounded-md border border-warning-line bg-warning-soft p-3 text-sm text-warning"
                data-testid="schedule-past-warning"
              >
                {t('form.endIsPast')}
              </p>
            ) : null}
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => guard.confirmNavigation(onClose)}
              >
                {tCommon('cancel')}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? tCommon('saving') : voucher ? t('form.update') : t('form.create')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <UnsavedChangesDialog guard={guard} />
    </>
  );
}
