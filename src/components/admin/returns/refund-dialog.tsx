'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { AdminField, AdminFormError, focusFirstInvalid } from '@/components/admin/form-field';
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
import { Textarea } from '@/components/ui/textarea';
import { useRefundAdminReturn } from '@/entities/admin/hooks';
import { refundableAmount, refundState, returnApiError } from '@/entities/admin/return-workflow';
import type { AdminReturn } from '@/entities/admin/types';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import { useToast } from '@/shared/ui/toast';

const REASON_MAX = 500;

/**
 * Sends the refund through the payment gateway. An unfinished refund is sent again as it was: the
 * API only accepts the same amount, so nothing can be edited then.
 */
export function RefundDialog({
  item,
  onClose,
  onInProgress,
}: {
  item: AdminReturn;
  onClose: () => void;
  /** Another refund of this return is running; the caller holds further attempts back. */
  onInProgress: () => void;
}) {
  const t = useTranslations('admin.returns');
  const tCommon = useTranslations('admin.common');
  const { currency } = useAdminFormat();
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();
  const refundReturn = useRefundAdminReturn();
  const resuming = refundState(item) === 'unfinished';
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [amountError, setAmountError] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const pending = refundReturn.isPending;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending || blocked) return;
    setFormError(null);
    const typed = amount.trim();
    if (typed && (!/^\d+$/.test(typed) || Number(typed) < 1)) {
      setAmountError(true);
      focusFirstInvalid(formRef.current);
      return;
    }
    try {
      await refundReturn.mutateAsync({
        id: item.id,
        ...(typed ? { amount: Number(typed) } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      toast({ title: t('refundSent'), variant: 'success' });
      onClose();
    } catch (error) {
      const refused = returnApiError(error);
      const refundable = refundableAmount(error);
      if (refused === 'inProgress') {
        setBlocked(true);
        onInProgress();
      }
      setFormError(
        refused === 'exceeds' && refundable !== null
          ? t('exceedsAmount', { amount: currency(refundable) })
          : refused
            ? t(`apiErrors.${refused}`)
            : adminErrorMessage(error, t('refundFailed')),
      );
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{resuming ? t('refundResumeTitle') : t('refundTitle')}</DialogTitle>
          <DialogDescription>
            {resuming
              ? t('refundResumeDescription', { amount: currency(item.refund?.amount ?? 0) })
              : t('refundDescription')}
          </DialogDescription>
        </DialogHeader>
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
          <AdminFormError message={formError} />
          {resuming ? null : (
            <>
              <AdminField
                id="refund-amount"
                label={t('refundAmount')}
                hint={t('refundAmountHint')}
                error={amountError ? t('refundAmountInvalid') : null}
              >
                {(control) => (
                  <Input
                    {...control}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={t('refundAmountAll')}
                    value={amount}
                    onChange={(event) => {
                      setAmount(event.target.value);
                      setAmountError(false);
                    }}
                  />
                )}
              </AdminField>
              <AdminField id="refund-reason" label={t('refundReason')}>
                {(control) => (
                  <Textarea
                    {...control}
                    rows={2}
                    maxLength={REASON_MAX}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                )}
              </AdminField>
            </>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              {tCommon('cancel')}
            </Button>
            <Button
              type="submit"
              disabled={pending || blocked}
              data-testid="admin-return-refund-submit"
            >
              {pending ? t('refundSending') : resuming ? t('refundResume') : t('refund')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
