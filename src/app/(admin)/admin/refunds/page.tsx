'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import {
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPageHeader,
  AdminPagination,
} from '@/components/admin/admin-ui';
import { OrderReference, shortOrderId } from '@/components/admin/orders/order-reference';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { orderStatusLabel } from '@/entities/admin/format';
import { useAdminRefundNeededPayments, useMarkPaymentRefunded } from '@/entities/admin/hooks';
import type { AdminOrderStatus, AdminRefundNeededPayment } from '@/entities/admin/types';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import { ApiClientError } from '@/lib/api/apiClient';
import { useToast } from '@/shared/ui/toast';

const PAGE_SIZE = 20;

function orderLabel(payment: AdminRefundNeededPayment): string {
  return payment.orderNumber || shortOrderId(payment.orderId);
}

export default function AdminRefundsPage() {
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<AdminRefundNeededPayment | null>(null);
  const { toast } = useToast();
  const t = useTranslations('admin.refunds');
  const tc = useTranslations('admin.common');
  const tui = useTranslations('admin.ui');
  const adminErrorMessage = useAdminErrorMessage();
  const { currency, date } = useAdminFormat();
  const tAdmin = useTranslations('admin');

  const query = useAdminRefundNeededPayments({ page, limit: PAGE_SIZE });
  const markRefunded = useMarkPaymentRefunded();

  const payments = query.data?.data ?? [];
  const totalItems = query.data?.pagination.totalItems ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));

  // Marking the last payment of a later page leaves `page` past the end.
  if (query.data && !query.isFetching && page > totalPages) setPage(totalPages);

  const handleConfirm = async () => {
    if (!target) return;
    const label = orderLabel(target);
    try {
      await markRefunded.mutateAsync(target.id);
      toast({
        title: t('markedTitle'),
        description: t('markedDescription', { order: label }),
        variant: 'success',
      });
      setTarget(null);
    } catch (error) {
      toast({
        title: t('markFailed'),
        description:
          error instanceof ApiClientError && error.code === 'NOT_REFUNDABLE'
            ? t('notRefundable')
            : adminErrorMessage(error, tui('errorFallback')),
        variant: 'destructive',
      });
      setTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader title={t('title')} description={t('description')} />

      <Card>
        <CardHeader>
          <CardTitle as="h2">
            {t('needsRefund')}
            {totalItems > 0 ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground">({totalItems})</span>
            ) : null}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {query.isLoading ? (
            <AdminLoading label={t('loading')} />
          ) : query.isError && !query.data ? (
            <AdminError error={query.error} onRetry={() => void query.refetch()} />
          ) : payments.length === 0 ? (
            <AdminEmpty message={t('empty')} />
          ) : (
            <>
              <Table className="table-cards">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('columns.orderNumber')}</TableHead>
                    <TableHead className="text-right">{t('columns.amount')}</TableHead>
                    <TableHead>{t('columns.orderStatus')}</TableHead>
                    <TableHead>{t('columns.paidAt')}</TableHead>
                    <TableHead>{t('columns.email')}</TableHead>
                    <TableHead className="text-right">{tc('actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((payment) => (
                    <TableRow key={payment.id} data-testid="admin-refund-row">
                      <TableCell>
                        <div>
                          <OrderReference
                            orderId={payment.orderId}
                            orderNumber={payment.orderNumber}
                            className="font-medium"
                          />
                          <p className="text-xs text-muted-foreground">
                            {t('paidWith', { provider: payment.provider })}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell
                        data-label={t('columns.amount')}
                        className="whitespace-nowrap text-right tabular-nums"
                      >
                        {currency(payment.amount)}
                      </TableCell>
                      <TableCell data-label={t('columns.orderStatus')}>
                        {orderStatusLabel(
                          tAdmin,
                          payment.orderStatus.toUpperCase() as AdminOrderStatus,
                        )}
                      </TableCell>
                      <TableCell data-label={t('columns.paidAt')}>{date(payment.paidAt)}</TableCell>
                      <TableCell data-label={t('columns.email')} className="break-all">
                        {payment.customerEmail ?? '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={markRefunded.isPending}
                          onClick={() => setTarget(payment)}
                        >
                          {t('markRefunded')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <AdminPagination
                page={page}
                totalPages={totalPages}
                onPageChange={setPage}
                disabled={query.isFetching}
              />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={target !== null}
        onOpenChange={(open) => !open && !markRefunded.isPending && setTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('confirmTitle')}</DialogTitle>
            <DialogDescription>
              {t.rich('confirmDescription', {
                order: target ? orderLabel(target) : '',
                amount: target ? currency(target.amount) : '',
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setTarget(null)}
              disabled={markRefunded.isPending}
            >
              {tc('cancel')}
            </Button>
            <Button onClick={() => void handleConfirm()} disabled={markRefunded.isPending}>
              {markRefunded.isPending ? tc('saving') : t('confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
