'use client';

import { RefreshCw, Repeat } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { AdminEmpty, AdminError, AdminLoading, AdminPagination } from '@/components/admin/admin-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { useAdminWebhookDeliveries, useReplayAdminWebhookDelivery } from '@/entities/admin/hooks';
import type { AdminWebhookEndpoint } from '@/entities/admin/types';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import {
  DELIVERY_STATUSES,
  canReplayDelivery,
  isDeliveryStatus,
  type DeliveryStatus,
} from '@/entities/admin/webhook-form';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui/toast';

const PAGE_SIZE = 25;
const ALL = 'all';

const STATUS_CLASSES: Record<DeliveryStatus, string> = {
  PENDING: 'border-warning-line bg-warning-soft text-warning',
  DELIVERING: 'border-info-line bg-info-soft text-info',
  DELIVERED: 'border-success-line bg-success-soft text-success',
  FAILED: 'border-warning-line bg-warning-soft text-warning',
  DLQ: 'border-danger-line bg-danger-soft text-danger',
};

export function DeliveriesCard({ endpoints }: { endpoints: AdminWebhookEndpoint[] }) {
  const t = useTranslations('admin.webhooks');
  const tCommon = useTranslations('admin.common');
  const { date } = useAdminFormat();
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();
  const [page, setPage] = useState(1);
  const [endpointFilter, setEndpointFilter] = useState(ALL);
  const [statusFilter, setStatusFilter] = useState<DeliveryStatus | typeof ALL>(ALL);
  const query = useAdminWebhookDeliveries({
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
    endpointId: endpointFilter === ALL ? undefined : endpointFilter,
    status: statusFilter === ALL ? undefined : statusFilter,
  });
  const replay = useReplayAdminWebhookDelivery();
  const deliveries = query.data?.data ?? [];
  const totalPages = Math.max(1, Math.ceil((query.data?.total ?? 0) / PAGE_SIZE));
  // Replaying the last failed delivery of a page can empty it.
  if (query.data && !query.isFetching && page > totalPages) setPage(totalPages);
  const endpointName = (id: string) =>
    endpoints.find((endpoint) => endpoint.id === id)?.name ?? t('deletedEndpoint');

  const handleReplay = async (id: string) => {
    try {
      await replay.mutateAsync(id);
      toast({ title: t('toast.replayQueued'), variant: 'success' });
    } catch (error) {
      toast({
        title: t('toast.replayFailed'),
        description: adminErrorMessage(error, tCommon('unknownError')),
        variant: 'destructive',
      });
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 lg:flex-row lg:items-center lg:justify-between">
        <CardTitle as="h2">{t('recentDeliveries')}</CardTitle>
        <div className="flex flex-wrap gap-2">
          <Select
            value={endpointFilter}
            onValueChange={(value) => {
              setEndpointFilter(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-44" aria-label={t('filterEndpoint')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('allEndpoints')}</SelectItem>
              {endpoints.map((endpoint) => (
                <SelectItem key={endpoint.id} value={endpoint.id}>
                  {endpoint.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={statusFilter}
            onValueChange={(value) => {
              setStatusFilter(value as DeliveryStatus | typeof ALL);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40" aria-label={t('filterStatus')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('allStatuses')}</SelectItem>
              {DELIVERY_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {t(`deliveryStatus.${status}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            aria-label={t('refresh')}
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw
              className={cn('h-4 w-4', query.isFetching && 'motion-safe:animate-spin')}
              aria-hidden="true"
            />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {query.isLoading ? (
          <AdminLoading label={t('loadingDeliveries')} />
        ) : query.isError && !query.data ? (
          <AdminError error={query.error} onRetry={() => void query.refetch()} />
        ) : deliveries.length === 0 ? (
          <AdminEmpty message={t('noDeliveries')} />
        ) : (
          <>
            <Table className="table-cards">
              <TableHeader>
                <TableRow>
                  <TableHead>{t('columns.endpoint')}</TableHead>
                  <TableHead>{tCommon('status')}</TableHead>
                  <TableHead>{t('columns.attempt')}</TableHead>
                  <TableHead>{t('columns.response')}</TableHead>
                  <TableHead>{t('columns.when')}</TableHead>
                  <TableHead className="text-right">{tCommon('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deliveries.map((delivery) => (
                  <TableRow key={delivery.id} data-testid="webhook-delivery-row">
                    <TableCell className="font-medium">
                      {endpointName(delivery.endpoint_id)}
                    </TableCell>
                    <TableCell data-label={tCommon('status')}>
                      <Badge
                        variant="outline"
                        className={cn(
                          'font-medium',
                          isDeliveryStatus(delivery.status) && STATUS_CLASSES[delivery.status],
                        )}
                      >
                        {isDeliveryStatus(delivery.status)
                          ? t(`deliveryStatus.${delivery.status}`)
                          : t('deliveryStatus.unknown')}
                      </Badge>
                    </TableCell>
                    <TableCell data-label={t('columns.attempt')} className="tabular-nums">
                      {t('attempts', { attempt: delivery.attempt, max: delivery.max_attempt })}
                    </TableCell>
                    <TableCell data-label={t('columns.response')} className="text-sm">
                      <span className="break-words">
                        {[delivery.response_status, delivery.last_error]
                          .filter(Boolean)
                          .join(' · ') || '-'}
                      </span>
                    </TableCell>
                    <TableCell
                      data-label={t('columns.when')}
                      className="whitespace-nowrap text-sm text-muted-foreground"
                    >
                      {date(delivery.updated_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={replay.isPending || !canReplayDelivery(delivery.status)}
                        onClick={() => void handleReplay(delivery.id)}
                      >
                        <Repeat className="mr-2 h-4 w-4" aria-hidden="true" />
                        {t('replay')}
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
  );
}
