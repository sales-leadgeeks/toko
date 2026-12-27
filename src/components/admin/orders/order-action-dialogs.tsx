'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { AdminField, AdminFormError, focusFirstInvalid } from '@/components/admin/form-field';
import { shortOrderId } from '@/components/admin/orders/order-reference';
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
import { Textarea } from '@/components/ui/textarea';
import {
  useAdminOrder,
  useConfirmAdminOrderPayment,
  useCreateAdminShipment,
} from '@/entities/admin/hooks';
import { orderApiError, type StatusConfirmation } from '@/entities/admin/order-workflow';
import type { AdminOrder } from '@/entities/admin/types';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';
import { useToast } from '@/shared/ui/toast';

export function orderLabel(order: Pick<AdminOrder, 'id' | 'orderNumber'>): string {
  return order.orderNumber ?? shortOrderId(order.id);
}

/** `(error, fallback) => message` for order actions, with the reason the API gave. */
export function useOrderErrorMessage() {
  const t = useTranslations('admin.orders.apiErrors');
  const adminErrorMessage = useAdminErrorMessage();
  return (error: unknown, fallback: string) => {
    const refused = orderApiError(error);
    return refused ? t(refused) : adminErrorMessage(error, fallback);
  };
}

const COURIERS = ['JNE', 'J&T', 'SiCepat', 'AnterAja', 'POS'];

/** The option matching the courier the customer chose at checkout (`jnt` is `J&T`). */
function courierOption(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const plain = (text: string) =>
    text
      .toLowerCase()
      .replace(/&/, 'n')
      .replace(/[^a-z]/g, '');
  return COURIERS.find((name) => plain(name) === plain(value)) ?? value.trim().toUpperCase();
}

export function ShipmentDialog({ order, onClose }: { order: AdminOrder; onClose: () => void }) {
  const t = useTranslations('admin.orders');
  const tCommon = useTranslations('admin.common');
  const { toast } = useToast();
  const errorMessage = useOrderErrorMessage();
  const createShipment = useCreateAdminShipment();
  const detail = useAdminOrder(order.id);
  const chosen = detail.data?.shippingOption;
  const chosenCourier = courierOption(chosen?.courier);
  const [courier, setCourier] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const guard = useUnsavedChangesGuard(courier !== '' || trackingNumber.trim() !== '');
  const selected = courier || chosenCourier || '';
  const options = selected && !COURIERS.includes(selected) ? [...COURIERS, selected] : COURIERS;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (createShipment.isPending) return;
    setSubmitted(true);
    setFormError(null);
    if (!selected || !trackingNumber.trim()) {
      focusFirstInvalid(formRef.current);
      return;
    }
    try {
      await createShipment.mutateAsync({
        orderId: order.id,
        courier: selected,
        trackingNumber: trackingNumber.trim(),
      });
      toast({
        title: t('toast.shipmentCreated'),
        description: t('toast.shipmentPacked', { order: orderLabel(order) }),
        variant: 'success',
      });
      onClose();
    } catch (error) {
      setFormError(errorMessage(error, t('toast.shipmentFailed')));
    }
  };

  return (
    <>
      <Dialog
        open
        onOpenChange={(open) =>
          !open && !createShipment.isPending && guard.confirmNavigation(onClose)
        }
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('shipment.title', { order: orderLabel(order) })}</DialogTitle>
            <DialogDescription>{t('shipment.description')}</DialogDescription>
          </DialogHeader>
          <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
            <AdminFormError message={formError} />
            <AdminField
              id="shipment-courier"
              label={t('shipment.courier')}
              hint={
                chosenCourier
                  ? t('shipment.chosen', {
                      option: [chosenCourier, chosen?.service].filter(Boolean).join(' '),
                    })
                  : undefined
              }
              error={submitted && !selected ? t('shipment.errors.courier') : null}
            >
              {(control) => (
                <Select value={selected} onValueChange={setCourier}>
                  <SelectTrigger {...control}>
                    <SelectValue placeholder={t('shipment.selectCourier')} />
                  </SelectTrigger>
                  <SelectContent>
                    {options.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </AdminField>
            <AdminField
              id="shipment-tracking"
              label={t('shipment.trackingNumber')}
              error={submitted && !trackingNumber.trim() ? t('shipment.errors.tracking') : null}
            >
              {(control) => (
                <Input
                  {...control}
                  value={trackingNumber}
                  autoComplete="off"
                  onChange={(event) => setTrackingNumber(event.target.value)}
                  placeholder={t('shipment.trackingPlaceholder')}
                />
              )}
            </AdminField>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                disabled={createShipment.isPending}
                onClick={() => guard.confirmNavigation(onClose)}
              >
                {tCommon('cancel')}
              </Button>
              <Button type="submit" disabled={createShipment.isPending}>
                {createShipment.isPending ? t('shipment.submitting') : t('shipment.submit')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <UnsavedChangesDialog guard={guard} />
    </>
  );
}

const NOTE_MAX = 500;

/** Settles a manual transfer that staff have checked against the bank account. */
export function ConfirmPaymentDialog({
  order,
  onClose,
}: {
  order: AdminOrder;
  onClose: () => void;
}) {
  const t = useTranslations('admin.orders');
  const tCommon = useTranslations('admin.common');
  const { currency } = useAdminFormat();
  const { toast } = useToast();
  const errorMessage = useOrderErrorMessage();
  const confirmPayment = useConfirmAdminOrderPayment();
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleConfirm = async (event: React.FormEvent) => {
    event.preventDefault();
    if (confirmPayment.isPending) return;
    setFormError(null);
    try {
      await confirmPayment.mutateAsync({ id: order.id, note: note.trim() });
      toast({
        title: t('toast.paymentConfirmed'),
        description: orderLabel(order),
        variant: 'success',
      });
      onClose();
    } catch (error) {
      setFormError(errorMessage(error, t('toast.paymentFailed')));
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !confirmPayment.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('confirmPayment.title')}</DialogTitle>
          <DialogDescription>
            {t.rich('confirmPayment.description', {
              order: orderLabel(order),
              amount: currency(order.total, order.currency),
              strong: (chunks) => <strong>{chunks}</strong>,
            })}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleConfirm} className="space-y-4">
          <AdminFormError message={formError} />
          <AdminField
            id="confirm-payment-note"
            label={t('confirmPayment.note')}
            hint={t('confirmPayment.noteHint')}
          >
            {(control) => (
              <Textarea
                {...control}
                rows={2}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            )}
          </AdminField>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={confirmPayment.isPending}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              type="submit"
              disabled={confirmPayment.isPending}
              data-testid="confirm-payment-submit"
            >
              {confirmPayment.isPending ? tCommon('saving') : t('confirmPayment.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Asks before a status change that cannot be undone. */
export function ConfirmStatusDialog({
  order,
  kind,
  pending,
  onConfirm,
  onClose,
}: {
  order: AdminOrder;
  kind: StatusConfirmation;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.orders.confirm');
  const tCommon = useTranslations('admin.common');
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(`${kind}.title`, { order: orderLabel(order) })}</DialogTitle>
          <DialogDescription>{t(`${kind}.description`)}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            {t('back')}
          </Button>
          <Button
            type="button"
            variant={kind === 'shipWithoutTracking' ? 'default' : 'destructive'}
            onClick={onConfirm}
            disabled={pending}
            data-testid="order-status-confirm"
          >
            {pending ? tCommon('saving') : t(`${kind}.confirm`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
