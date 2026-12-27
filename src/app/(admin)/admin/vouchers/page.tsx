'use client';

import { Banknote, CalendarOff, Edit, Percent, Plus, Search, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import {
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPageHeader,
  AdminPagination,
  AdminStatTile,
} from '@/components/admin/admin-ui';
import { VoucherDialog } from '@/components/admin/vouchers/voucher-dialog';
import { Badge } from '@/components/ui/badge';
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
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { adminApi } from '@/entities/admin/api';
import { voucherStatus, voucherValueLabel, type VoucherStatus } from '@/entities/admin/format';
import {
  useAdminVouchers,
  useAdminVoucherStats,
  useDeleteAdminVoucher,
  useUpdateAdminVoucher,
} from '@/entities/admin/hooks';
import type { AdminVoucher } from '@/entities/admin/types';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import { useFreshRow } from '@/entities/admin/use-fresh-row';
import {
  isVoucherScoped,
  voucherApiError,
  voucherFormToInput,
  voucherToForm,
} from '@/entities/admin/voucher-form';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui/toast';

const PAGE_SIZE = 20;

const STATUS_CLASSES: Record<VoucherStatus, string> = {
  active: 'border-success-line bg-success-soft text-success',
  scheduled: 'border-info-line bg-info-soft text-info',
  ended: 'bg-muted text-muted-foreground',
  exhausted: 'border-warning-line bg-warning-soft text-warning',
};

export default function VouchersPage() {
  const t = useTranslations('admin.vouchers');
  const tAdmin = useTranslations('admin');
  const tCommon = useTranslations('admin.common');
  const { format, currency, date } = useAdminFormat();
  const canWrite = useAdminAccess().can('promotions:write');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search);
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();

  /** `null` is closed; `'new'` creates, a voucher edits it. */
  const [dialog, setDialog] = useState<AdminVoucher | 'new' | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminVoucher | null>(null);
  const [endTarget, setEndTarget] = useState<AdminVoucher | null>(null);

  const updateVoucher = useUpdateAdminVoucher();
  const fresh = useFreshRow<AdminVoucher>(async ({ code }) => {
    const { data } = await adminApi.getVouchers({ page: 1, limit: 100, search: code });
    return data.find((voucher) => voucher.code === code);
  });

  const openEdit = async (voucher: AdminVoucher) => {
    const current = await fresh.read(voucher);
    // Another dialog can have been opened meanwhile; it stays.
    if (current) setDialog((open) => open ?? current);
  };
  const isEnding = updateVoucher.isPending || fresh.readingId !== null;

  const query = useAdminVouchers({
    page,
    limit: PAGE_SIZE,
    search: debouncedSearch || undefined,
  });
  const stats = useAdminVoucherStats();
  const deleteVoucher = useDeleteAdminVoucher();

  const vouchers = query.data?.data ?? [];
  const totalItems = query.data?.pagination.totalItems ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  // Deleting the last voucher of a later page leaves `page` past the end.
  if (query.data && !query.isFetching && page > totalPages) setPage(totalPages);

  const reportFailure = (error: unknown, title: string, action: 'update' | 'delete') => {
    const refused = voucherApiError(error, action);
    toast({
      title,
      description: refused
        ? t(`apiErrors.${refused}`)
        : adminErrorMessage(error, tCommon('unknownError')),
      variant: 'destructive',
    });
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteVoucher.mutateAsync(deleteTarget.code);
      toast({ title: t('toast.deleted'), description: deleteTarget.code, variant: 'success' });
    } catch (error) {
      reportFailure(error, t('toast.deleteFailed'), 'delete');
    } finally {
      setDeleteTarget(null);
    }
  };

  /** Stops a voucher now and keeps it and its usage history. */
  const handleEnd = async () => {
    if (!endTarget) return;
    const current = await fresh.read(endTarget);
    if (!current) {
      setEndTarget(null);
      return;
    }
    try {
      await updateVoucher.mutateAsync({
        code: endTarget.code,
        data: {
          ...voucherFormToInput(voucherToForm(current), current),
          validTo: new Date().toISOString(),
        },
      });
      toast({ title: t('toast.ended'), description: endTarget.code, variant: 'success' });
    } catch (error) {
      reportFailure(error, t('toast.endFailed'), 'update');
    } finally {
      setEndTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('title')}
        description={t('description')}
        actions={
          canWrite ? (
            <Button onClick={() => setDialog('new')}>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              {t('create')}
            </Button>
          ) : null
        }
      />

      {stats.data ? (
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <AdminStatTile label={t('stats.total')} value={stats.data.totalVouchers} />
          <AdminStatTile label={t('stats.active')} value={stats.data.activeVouchers} />
          <AdminStatTile label={t('stats.redemptions')} value={stats.data.totalUsage} />
        </div>
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle as="h2">
            {t('all')}
            {totalItems > 0 ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground">({totalItems})</span>
            ) : null}
          </CardTitle>
          <div className="relative w-full sm:w-72">
            <Search
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              placeholder={t('searchPlaceholder')}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              className="pl-10"
              aria-label={t('searchLabel')}
            />
          </div>
        </CardHeader>
        <CardContent>
          {query.isLoading ? (
            <AdminLoading label={t('loading')} />
          ) : query.isError && !query.data ? (
            <AdminError error={query.error} onRetry={() => void query.refetch()} />
          ) : vouchers.length === 0 ? (
            <AdminEmpty
              message={debouncedSearch ? t('noMatches') : t('empty')}
              action={
                canWrite && !debouncedSearch ? (
                  <Button size="sm" onClick={() => setDialog('new')}>
                    {t('create')}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table className="table-cards">
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('columns.code')}</TableHead>
                      <TableHead>{t('columns.kind')}</TableHead>
                      <TableHead className="text-right">{t('columns.value')}</TableHead>
                      <TableHead className="text-right">{t('columns.minSpend')}</TableHead>
                      <TableHead>{t('columns.usage')}</TableHead>
                      <TableHead>{t('columns.period')}</TableHead>
                      <TableHead>{tCommon('status')}</TableHead>
                      {canWrite ? (
                        <TableHead className="text-right">{tCommon('actions')}</TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {vouchers.map((voucher) => {
                      const status = voucherStatus(voucher);
                      return (
                        <TableRow key={voucher.id} data-testid="admin-voucher-row">
                          <TableCell>
                            <span className="break-all font-mono font-medium">{voucher.code}</span>
                            {isVoucherScoped(voucher) ? (
                              <span className="ml-2 text-xs text-muted-foreground md:ml-0 md:block">
                                {t('scoped')}
                              </span>
                            ) : null}
                          </TableCell>
                          <TableCell data-label={t('columns.kind')}>
                            <span className="inline-flex items-center gap-1 text-sm">
                              {voucher.kind === 'percent' ? (
                                <Percent className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <Banknote className="h-3 w-3" aria-hidden="true" />
                              )}
                              {tAdmin(`voucher.kind.${voucher.kind}`)}
                            </span>
                          </TableCell>
                          <TableCell
                            data-label={t('columns.value')}
                            className="whitespace-nowrap text-right tabular-nums"
                          >
                            {voucherValueLabel(tAdmin, format, voucher)}
                          </TableCell>
                          <TableCell
                            data-label={t('columns.minSpend')}
                            className="whitespace-nowrap text-right tabular-nums"
                          >
                            {voucher.minSpend > 0 ? currency(voucher.minSpend) : '-'}
                          </TableCell>
                          <TableCell data-label={t('columns.usage')}>
                            <span className="text-sm tabular-nums">
                              {voucher.usageLimit == null
                                ? t('usageUnlimited', { used: voucher.usedCount })
                                : t('usage', {
                                    used: voucher.usedCount,
                                    limit: voucher.usageLimit,
                                  })}
                            </span>
                          </TableCell>
                          <TableCell data-label={t('columns.period')} className="text-sm">
                            {voucher.validFrom || voucher.validTo ? (
                              <span>
                                {voucher.validFrom ? (
                                  <span className="block whitespace-nowrap">
                                    {t('from', { date: date(voucher.validFrom) })}
                                  </span>
                                ) : null}
                                {voucher.validTo ? (
                                  <span className="block whitespace-nowrap">
                                    {t('until', { date: date(voucher.validTo) })}
                                  </span>
                                ) : null}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">{t('always')}</span>
                            )}
                          </TableCell>
                          <TableCell data-label={tCommon('status')}>
                            <Badge
                              variant="outline"
                              className={cn('font-medium', STATUS_CLASSES[status])}
                              data-status={status}
                            >
                              {t(`status.${status}`)}
                            </Badge>
                          </TableCell>
                          {canWrite ? (
                            <TableCell data-label={tCommon('actions')} className="text-right">
                              <div className="flex justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={t('editCode', { code: voucher.code })}
                                  aria-busy={fresh.readingId === voucher.id}
                                  onClick={() => void openEdit(voucher)}
                                >
                                  <Edit className="h-4 w-4" aria-hidden="true" />
                                </Button>
                                {status === 'active' ? (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={t('endCode', { code: voucher.code })}
                                    onClick={() => setEndTarget(voucher)}
                                  >
                                    <CalendarOff className="h-4 w-4" aria-hidden="true" />
                                  </Button>
                                ) : null}
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="text-destructive"
                                  aria-label={t('deleteCode', { code: voucher.code })}
                                  onClick={() => setDeleteTarget(voucher)}
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              </div>
                            </TableCell>
                          ) : null}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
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

      {dialog !== null ? (
        <VoucherDialog voucher={dialog === 'new' ? null : dialog} onClose={() => setDialog(null)} />
      ) : null}

      <Dialog
        open={endTarget !== null}
        onOpenChange={(open) => !open && !isEnding && setEndTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('endTitle')}</DialogTitle>
            <DialogDescription>
              {t.rich('endConfirm', {
                code: endTarget?.code ?? '',
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setEndTarget(null)} disabled={isEnding}>
              {tCommon('cancel')}
            </Button>
            <Button onClick={() => void handleEnd()} disabled={isEnding}>
              {isEnding ? tCommon('saving') : t('end')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && !deleteVoucher.isPending && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('deleteTitle')}</DialogTitle>
            <DialogDescription>
              {t.rich('deleteConfirm', {
                code: deleteTarget?.code ?? '',
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteVoucher.isPending}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleDelete()}
              disabled={deleteVoucher.isPending}
            >
              {deleteVoucher.isPending ? tCommon('deleting') : tCommon('delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
