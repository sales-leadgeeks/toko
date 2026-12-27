'use client';

import { BadgeCheck, Download, Loader2, Truck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import {
  ConfirmPaymentDialog,
  ConfirmStatusDialog,
  ShipmentDialog,
  orderLabel,
  useOrderErrorMessage,
} from '@/components/admin/orders/order-action-dialogs';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { orderStatusLabel } from '@/entities/admin/format';
import { useDownloadAdminInvoice, useUpdateAdminOrderStatus } from '@/entities/admin/hooks';
import {
  allowedTargets,
  canConfirmPayment,
  canCreateShipment,
  confirmationFor,
  type StatusConfirmation,
} from '@/entities/admin/order-workflow';
import type { AdminOrder, AdminOrderStatus } from '@/entities/admin/types';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { canOfferInvoice, invoiceErrorKind } from '@/entities/orders/api/invoice';
import { useToast } from '@/shared/ui/toast';

/** Changes an order's status, asking first when the change cannot be undone. */
export function OrderStatusControl({
  order,
  onRefundNeeded,
}: {
  order: AdminOrder;
  /** A paid order was cancelled, so its payment has to be sent back. */
  onRefundNeeded: (order: AdminOrder) => void;
}) {
  const t = useTranslations('admin.orders');
  const tAdmin = useTranslations('admin');
  const { toast } = useToast();
  const errorMessage = useOrderErrorMessage();
  const updateStatus = useUpdateAdminOrderStatus();
  const [asking, setAsking] = useState<{
    kind: StatusConfirmation;
    target: AdminOrderStatus;
    /** The status the question is about; the row can change while it is open. */
    from: AdminOrderStatus;
  } | null>(null);
  const targets = allowedTargets(order.status);

  if (!useAdminAccess().can('orders:write') || targets.length === 0) return null;

  const change = async (status: AdminOrderStatus, from: AdminOrderStatus) => {
    try {
      await updateStatus.mutateAsync({
        id: order.id,
        status,
        // The API also cancels an order that was paid since, which needs another decision.
        ...(status === 'CANCELLED' && { from }),
      });
      toast({
        title: t('toast.statusUpdated'),
        description: t('toast.statusChange', {
          order: orderLabel(order),
          status: orderStatusLabel(tAdmin, status),
        }),
        variant: 'success',
      });
      if (status === 'CANCELLED' && order.paymentStatus === 'PAID') onRefundNeeded(order);
    } catch (error) {
      toast({
        title: t('toast.statusFailed'),
        description: errorMessage(error, t('toast.transitionNotAllowed')),
        variant: 'destructive',
      });
    } finally {
      setAsking(null);
    }
  };

  return (
    <>
      <Select
        value=""
        onValueChange={(value) => {
          const target = value as AdminOrderStatus;
          const kind = confirmationFor(order, target);
          if (kind) setAsking({ kind, target, from: order.status });
          else void change(target, order.status);
        }}
        disabled={updateStatus.isPending}
      >
        <SelectTrigger
          data-testid="admin-order-status-select"
          className="h-9 w-32 text-xs"
          aria-label={t('changeStatusFor', { order: orderLabel(order) })}
        >
          <SelectValue placeholder={t('advanceTo')} />
        </SelectTrigger>
        <SelectContent>
          {targets.map((target) => (
            <SelectItem
              key={target}
              value={target}
              data-testid={`admin-order-status-option-${target}`}
            >
              {t(`targets.${target as 'PACKED'}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {asking ? (
        <ConfirmStatusDialog
          order={order}
          kind={asking.kind}
          pending={updateStatus.isPending}
          onConfirm={() => void change(asking.target, asking.from)}
          onClose={() => setAsking(null)}
        />
      ) : null}
    </>
  );
}

/** Confirm payment, create shipment and invoice, each only when it is possible and allowed. */
export function OrderActionButtons({
  order,
  compact = false,
}: {
  order: AdminOrder;
  /** Icon buttons, for table rows. */
  compact?: boolean;
}) {
  const t = useTranslations('admin.orders');
  const tInvoice = useTranslations('admin.orders.invoice');
  const access = useAdminAccess();
  const { toast } = useToast();
  const errorMessage = useOrderErrorMessage();
  const downloadInvoice = useDownloadAdminInvoice();
  const [dialog, setDialog] = useState<'payment' | 'shipment' | null>(null);
  const label = orderLabel(order);

  const handleInvoice = async () => {
    try {
      await downloadInvoice.mutateAsync({ id: order.id, orderNumber: order.orderNumber });
    } catch (error) {
      const kind = invoiceErrorKind(error, { cancelled: order.status === 'CANCELLED' });
      toast({
        title: tInvoice('failed'),
        description:
          kind === 'notAvailable' || kind === 'notAvailableCancelled'
            ? tInvoice(kind)
            : errorMessage(error, tInvoice('failed')),
        variant: 'destructive',
      });
    }
  };

  const button = (
    key: string,
    options: {
      icon: typeof Truck;
      text: string;
      name: string;
      onClick: () => void;
      busy?: boolean;
      testId: string;
    },
  ) => {
    const Icon = options.busy ? Loader2 : options.icon;
    return (
      <Button
        key={key}
        type="button"
        variant={compact ? 'ghost' : 'outline'}
        size={compact ? 'icon' : 'sm'}
        aria-label={compact ? options.name : undefined}
        title={compact ? options.text : undefined}
        disabled={options.busy}
        onClick={options.onClick}
        data-testid={options.testId}
      >
        <Icon
          className={`h-4 w-4 ${compact ? '' : 'mr-2'} ${options.busy ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        {compact ? null : options.text}
      </Button>
    );
  };

  return (
    <>
      {access.can('refunds:write') && canConfirmPayment(order)
        ? button('payment', {
            icon: BadgeCheck,
            text: t('confirmPayment.button'),
            name: t('confirmPayment.buttonFor', { order: label }),
            onClick: () => setDialog('payment'),
            testId: 'admin-order-confirm-payment',
          })
        : null}
      {access.can('orders:write') && canCreateShipment(order)
        ? button('shipment', {
            icon: Truck,
            text: t('createShipment'),
            name: t('createShipmentFor', { order: label }),
            onClick: () => setDialog('shipment'),
            testId: 'admin-order-create-shipment',
          })
        : null}
      {!compact && canOfferInvoice(order.status, { status: order.paymentStatus.toLowerCase() })
        ? button('invoice', {
            icon: Download,
            text: tInvoice('download'),
            name: tInvoice('download'),
            onClick: () => void handleInvoice(),
            busy: downloadInvoice.isPending,
            testId: 'admin-order-invoice',
          })
        : null}
      {dialog === 'payment' ? (
        <ConfirmPaymentDialog order={order} onClose={() => setDialog(null)} />
      ) : null}
      {dialog === 'shipment' ? (
        <ShipmentDialog order={order} onClose={() => setDialog(null)} />
      ) : null}
    </>
  );
}
