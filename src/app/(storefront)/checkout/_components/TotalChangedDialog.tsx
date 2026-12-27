'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import type { CheckoutResponse } from '@/entities/checkout/api/hooks';
import { useCancelOrderMutation } from '@/entities/orders/api/hooks';
import { useFormat } from '@/shared/i18n/use-format';
import { useErrorMessage } from '@/shared/lib/error-messages';

interface TotalChangedDialogProps {
  order: CheckoutResponse;
  /** The total the customer saw when they ordered. */
  expectedTotal: number;
  onAccept: () => void;
  onCancelled: () => void;
}

/**
 * The order was created with another total than the one shown, usually because the voucher stopped
 * applying in between. Nothing is paid until the customer agrees, so there is no way around the two
 * buttons.
 */
export function TotalChangedDialog({
  order,
  expectedTotal,
  onAccept,
  onCancelled,
}: TotalChangedDialogProps) {
  const t = useTranslations('checkout.totalChanged');
  const fmt = useFormat();
  const errorMessage = useErrorMessage();
  const cancel = useCancelOrderMutation(order.orderId);
  const keepOpen = (event: Event) => event.preventDefault();

  return (
    <DialogPrimitive.Root open>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm" />
        <DialogPrimitive.Content
          className="fixed inset-x-4 top-1/2 z-50 mx-auto max-w-md -translate-y-1/2 space-y-4 rounded-2xl border bg-background p-6 shadow-lg"
          onEscapeKeyDown={keepOpen}
          onPointerDownOutside={keepOpen}
          onInteractOutside={keepOpen}
        >
          <div className="space-y-1.5">
            <DialogPrimitive.Title className="text-lg font-semibold">
              {t('title')}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="text-sm text-muted-foreground">
              {t('description', { number: order.orderNumber })}
            </DialogPrimitive.Description>
          </div>
          <dl className="space-y-2 rounded-lg border p-4 text-sm">
            <div className="flex items-center justify-between gap-4 text-muted-foreground">
              <dt>{t('before')}</dt>
              <dd>{fmt.currency(expectedTotal)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 font-semibold">
              <dt>{t('now')}</dt>
              <dd className="text-base">{fmt.currency(order.total)}</dd>
            </div>
          </dl>
          {cancel.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {t('cancelFailed')} {errorMessage(cancel.error)}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={cancel.isPending}
              onClick={() => cancel.mutate(undefined, { onSuccess: onCancelled })}
            >
              {cancel.isPending ? t('cancelling') : t('cancel')}
            </Button>
            <Button type="button" disabled={cancel.isPending} onClick={onAccept}>
              {t('accept', { total: fmt.currency(order.total) })}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
