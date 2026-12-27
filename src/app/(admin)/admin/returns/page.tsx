'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import {
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPageHeader,
  AdminPagination,
} from '@/components/admin/admin-ui';
import { OrderReference } from '@/components/admin/orders/order-reference';
import { RefundDialog } from '@/components/admin/returns/refund-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  useAdminOrderNumbers,
  useAdminReturns,
  useUpdateAdminReturn,
} from '@/entities/admin/hooks';
import {
  canRefundReturn,
  nextReturnStatuses,
  refundState,
  returnApiError,
} from '@/entities/admin/return-workflow';
import type { AdminReturn, ReturnStatus } from '@/entities/admin/types';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import { usePagedList } from '@/entities/admin/use-paged-list';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui/toast';

const PAGE_SIZE = 20;
const ALL = 'all';
/** How long the API treats a refund as running before it may be sent again. */
const IN_PROGRESS_MS = 60_000;

const STATUSES: ReturnStatus[] = [
  'REQUESTED',
  'APPROVED',
  'RECEIVED',
  'REFUNDED',
  'REJECTED',
  'CANCELLED',
];

const STATUS_CLASSES: Record<ReturnStatus, string> = {
  REQUESTED: 'border-warning-line bg-warning-soft text-warning',
  APPROVED: 'border-info-line bg-info-soft text-info',
  RECEIVED: 'border-info-line bg-info-soft text-info',
  REFUNDED: 'border-success-line bg-success-soft text-success',
  REJECTED: 'border-danger-line bg-danger-soft text-danger',
  CANCELLED: 'bg-muted text-muted-foreground',
};

/** Ids of returns whose refund is running elsewhere; each clears itself after a minute. */
function useRunningRefunds() {
  const [running, setRunning] = useState<ReadonlySet<string>>(new Set());
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const hold = (id: string) => {
    setRunning((current) => new Set(current).add(id));
    timers.current.push(
      setTimeout(
        () => setRunning((current) => new Set([...current].filter((other) => other !== id))),
        IN_PROGRESS_MS,
      ),
    );
  };
  return { running, hold };
}

export default function AdminReturnsPage() {
  const t = useTranslations('admin.returns');
  const tCommon = useTranslations('admin.common');
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage({ preferFallback: true });
  const { currency, date } = useAdminFormat();
  const access = useAdminAccess();
  const canWrite = access.can('returns:write');
  const canRefund = access.can('refunds:write');
  const returnsQuery = useAdminReturns();
  const orderNumbers = useAdminOrderNumbers({ enabled: access.can('orders:read') });
  const updateReturn = useUpdateAdminReturn();
  const { running, hold } = useRunningRefunds();
  const [statusFilter, setStatusFilter] = useState<ReturnStatus | typeof ALL>(ALL);
  const [refundTarget, setRefundTarget] = useState<AdminReturn | null>(null);
  /** Rejecting and cancelling end the return for the customer, so they are confirmed. */
  const [asking, setAsking] = useState<{ item: AdminReturn; status: ReturnStatus } | null>(null);

  const items = (returnsQuery.data ?? []).filter(
    (item) => statusFilter === ALL || item.status === statusFilter,
  );
  const { page, setPage, totalPages, pageItems } = usePagedList(items, PAGE_SIZE);

  const update = async (item: AdminReturn, status: ReturnStatus) => {
    try {
      await updateReturn.mutateAsync({ id: item.id, status, from: item.status });
      toast({ title: t('updated', { status: t(`status.${status}`) }), variant: 'success' });
    } catch (error) {
      const refused = returnApiError(error);
      toast({
        title: t('updateFailed'),
        description: refused
          ? t(`apiErrors.${refused}`)
          : adminErrorMessage(error, tCommon('unknownError')),
        variant: 'destructive',
      });
    } finally {
      setAsking(null);
    }
  };

  const refundLine = (item: AdminReturn) => {
    if (!item.refund) return null;
    const amount = currency(item.refund.amount);
    const state = refundState(item);
    if (state === 'none') return null;
    return (
      <p
        className={cn(
          'text-sm',
          state === 'failed' && 'text-destructive',
          state === 'unfinished' && 'text-warning',
          state === 'done' && 'text-muted-foreground',
        )}
        data-testid="admin-return-refund-state"
        data-state={state}
      >
        {t(`refundState.${state}`, { amount })}
      </p>
    );
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Select
            value={statusFilter}
            onValueChange={(value) => {
              setStatusFilter(value as ReturnStatus | typeof ALL);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-52" aria-label={t('filterLabel')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('allStatuses')}</SelectItem>
              {STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {t(`status.${status}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      {returnsQuery.isPending ? (
        <AdminLoading />
      ) : returnsQuery.isError && !returnsQuery.data ? (
        <AdminError error={returnsQuery.error} onRetry={() => void returnsQuery.refetch()} />
      ) : items.length === 0 ? (
        <AdminEmpty message={statusFilter === ALL ? t('empty') : t('emptyFiltered')} />
      ) : (
        <>
          <ul className="space-y-3">
            {pageItems.map((item) => {
              const isRunning = running.has(item.id);
              const steps = canWrite ? nextReturnStatuses(item, returnsQuery.data) : [];
              const refundable = canRefundReturn(item);
              return (
                <li key={item.id} data-testid="admin-return-row" data-return-id={item.id}>
                  <Card>
                    <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <OrderReference
                            orderId={item.orderId}
                            orderNumber={orderNumbers.get(item.orderId)}
                            className="font-medium"
                          />
                          <Badge
                            variant="outline"
                            className={cn('font-medium', STATUS_CLASSES[item.status])}
                            data-testid="admin-return-status"
                            data-status={item.status}
                          >
                            {t(`status.${item.status}`)}
                          </Badge>
                        </div>
                        <p className="text-sm">{item.reason}</p>
                        {item.notes ? (
                          <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                            {item.notes}
                          </p>
                        ) : null}
                        {refundLine(item)}
                        <p className="text-xs text-muted-foreground">
                          {t('requestedAt', { date: date(item.createdAt) })}
                        </p>
                      </div>
                      {steps.length > 0 || refundable ? (
                        <div className="flex shrink-0 flex-col gap-1 lg:items-end">
                          <div className="flex flex-wrap gap-2">
                            {steps.map((status) => (
                              <Button
                                key={status}
                                size="sm"
                                variant={status === 'APPROVED' ? 'default' : 'outline'}
                                disabled={updateReturn.isPending}
                                onClick={() =>
                                  status === 'REJECTED' || status === 'CANCELLED'
                                    ? setAsking({ item, status })
                                    : void update(item, status)
                                }
                                data-testid={`admin-return-status-${status}`}
                              >
                                {t(`actions.${status as 'APPROVED'}`)}
                              </Button>
                            ))}
                            {refundable && canRefund ? (
                              <Button
                                size="sm"
                                disabled={isRunning || updateReturn.isPending}
                                onClick={() => setRefundTarget(item)}
                                data-testid="admin-return-refund"
                              >
                                {refundState(item) === 'unfinished'
                                  ? t('refundResume')
                                  : t('refund')}
                              </Button>
                            ) : null}
                          </div>
                          {isRunning ? (
                            <p role="status" className="text-xs text-warning">
                              {t('refundWait')}
                            </p>
                          ) : refundable && !canRefund ? (
                            <p className="text-xs text-muted-foreground">{t('refundByManager')}</p>
                          ) : null}
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
          <AdminPagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}

      {refundTarget ? (
        <RefundDialog
          item={refundTarget}
          onClose={() => setRefundTarget(null)}
          onInProgress={() => hold(refundTarget.id)}
        />
      ) : null}

      <Dialog
        open={asking !== null}
        onOpenChange={(open) => !open && !updateReturn.isPending && setAsking(null)}
      >
        <DialogContent>
          {asking ? (
            <>
              <DialogHeader>
                <DialogTitle>{t(`confirm.${asking.status as 'REJECTED'}.title`)}</DialogTitle>
                <DialogDescription>
                  {t(`confirm.${asking.status as 'REJECTED'}.description`)}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  variant="outline"
                  onClick={() => setAsking(null)}
                  disabled={updateReturn.isPending}
                >
                  {tCommon('back')}
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => void update(asking.item, asking.status)}
                  disabled={updateReturn.isPending}
                  data-testid="admin-return-confirm"
                >
                  {updateReturn.isPending
                    ? tCommon('saving')
                    : t(`actions.${asking.status as 'REJECTED'}`)}
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
