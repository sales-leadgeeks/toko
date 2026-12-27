'use client';

import { CalendarClock, Edit, Plus, Search } from 'lucide-react';
import Link from 'next/link';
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
import { FLASH_SALE_STATUSES } from '@/components/admin/flash-sales/flash-sale-form';
import { FlashSaleStateBadge } from '@/components/admin/flash-sales/flash-sale-state-badge';
import { AdminField } from '@/components/admin/form-field';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { flashSaleApiError } from '@/entities/admin/flash-sale-form';
import { useAdminFlashSales, useUpdateAdminFlashSaleStatus } from '@/entities/admin/hooks';
import type { AdminFlashSale, AdminFlashSaleStatus } from '@/entities/admin/types';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import { usePagedList } from '@/entities/admin/use-paged-list';
import { useToast } from '@/shared/ui/toast';

const PAGE_SIZE = 20;

export default function FlashSalesPage() {
  const t = useTranslations('admin.flashSales');
  const tCommon = useTranslations('admin.common');
  const { date } = useAdminFormat();
  const canWrite = useAdminAccess().can('promotions:write');
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();
  const [search, setSearch] = useState('');
  const [statusTarget, setStatusTarget] = useState<{
    sale: AdminFlashSale;
    status: AdminFlashSaleStatus;
  } | null>(null);

  const query = useAdminFlashSales();
  const updateStatus = useUpdateAdminFlashSaleStatus();

  const term = search.trim().toLowerCase();
  const matches = (query.data ?? []).filter(
    (sale) => !term || `${sale.name} ${sale.slug}`.toLowerCase().includes(term),
  );
  const { page, setPage, totalPages, pageItems } = usePagedList(matches, PAGE_SIZE);

  const handleStatusChange = async () => {
    if (!statusTarget) return;
    const { sale, status } = statusTarget;
    try {
      await updateStatus.mutateAsync({ id: sale.id, status });
      toast({
        title: t('toast.statusUpdated'),
        description: t('toast.statusChange', { name: sale.name, status: t(`status.${status}`) }),
        variant: 'success',
      });
    } catch (error) {
      const refused = flashSaleApiError(error);
      toast({
        title: t('toast.statusFailed'),
        description: refused
          ? t(`apiErrors.${refused}`)
          : adminErrorMessage(error, tCommon('unknownError')),
        variant: 'destructive',
      });
    } finally {
      setStatusTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('title')}
        description={t('description')}
        actions={
          canWrite ? (
            <Button asChild>
              <Link href="/admin/flash-sales/new">
                <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                {t('create')}
              </Link>
            </Button>
          ) : null
        }
      />

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle as="h2">
            {t('all')}
            {matches.length > 0 ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                ({matches.length})
              </span>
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
          ) : matches.length === 0 ? (
            <AdminEmpty
              message={term ? t('noMatches') : t('empty')}
              action={
                canWrite && !term ? (
                  <Button asChild size="sm">
                    <Link href="/admin/flash-sales/new">{t('createFirst')}</Link>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <Table className="table-cards">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('columns.campaign')}</TableHead>
                    <TableHead>{tCommon('status')}</TableHead>
                    <TableHead>{t('columns.period')}</TableHead>
                    <TableHead className="text-right">{t('columns.items')}</TableHead>
                    <TableHead className="text-right">{t('columns.totalSold')}</TableHead>
                    {canWrite ? (
                      <TableHead className="text-right">{tCommon('actions')}</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageItems.map((sale) => (
                    <TableRow key={sale.id} data-testid="admin-flash-sale-row">
                      <TableCell>
                        {canWrite ? (
                          <Link
                            href={`/admin/flash-sales/${sale.id}/edit` as never}
                            className="font-medium hover:underline"
                          >
                            {sale.name}
                          </Link>
                        ) : (
                          <span className="font-medium">{sale.name}</span>
                        )}
                      </TableCell>
                      <TableCell data-label={tCommon('status')}>
                        <FlashSaleStateBadge sale={sale} />
                      </TableCell>
                      <TableCell data-label={t('columns.period')} className="text-sm">
                        <span>
                          <span className="block whitespace-nowrap">
                            {t('from', { date: date(sale.startsAt) })}
                          </span>
                          <span className="block whitespace-nowrap">
                            {t('until', { date: date(sale.endsAt) })}
                          </span>
                        </span>
                      </TableCell>
                      <TableCell
                        data-label={t('columns.items')}
                        className="text-right tabular-nums"
                      >
                        {sale.items.length}
                      </TableCell>
                      <TableCell
                        data-label={t('columns.totalSold')}
                        className="text-right tabular-nums"
                      >
                        {sale.items.reduce((sum, item) => sum + item.soldCount, 0)}
                      </TableCell>
                      {canWrite ? (
                        <TableCell data-label={tCommon('actions')} className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={t('changeStatusFor', { name: sale.name })}
                              onClick={() => setStatusTarget({ sale, status: sale.status })}
                            >
                              <CalendarClock className="h-4 w-4" aria-hidden="true" />
                            </Button>
                            <Button asChild variant="ghost" size="icon">
                              <Link
                                href={`/admin/flash-sales/${sale.id}/edit` as never}
                                aria-label={t('editName', { name: sale.name })}
                              >
                                <Edit className="h-4 w-4" aria-hidden="true" />
                              </Link>
                            </Button>
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <AdminPagination page={page} totalPages={totalPages} onPageChange={setPage} />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={statusTarget !== null}
        onOpenChange={(open) => !open && !updateStatus.isPending && setStatusTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('statusDialogTitle', { name: statusTarget?.sale.name ?? '' })}
            </DialogTitle>
            <DialogDescription>{t('edit.statusHint')}</DialogDescription>
          </DialogHeader>
          {statusTarget ? (
            <AdminField id="fs-new-status" label={t('newStatus')}>
              {(control) => (
                <Select
                  value={statusTarget.status}
                  onValueChange={(value) =>
                    setStatusTarget({ ...statusTarget, status: value as AdminFlashSaleStatus })
                  }
                >
                  <SelectTrigger {...control}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FLASH_SALE_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {t(`status.${status}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </AdminField>
          ) : null}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setStatusTarget(null)}
              disabled={updateStatus.isPending}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              onClick={() => void handleStatusChange()}
              disabled={
                updateStatus.isPending || statusTarget?.status === statusTarget?.sale.status
              }
            >
              {updateStatus.isPending ? tCommon('saving') : t('updateStatus')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
