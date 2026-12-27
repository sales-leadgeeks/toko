'use client';

import { Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import {
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPageHeader,
  AdminPagination,
} from '@/components/admin/admin-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import {
  AUDIT_METHODS,
  auditActionText,
  auditLogQuery,
  type AuditLogFilters,
  type AuditMethod,
} from '@/entities/admin/audit-log-view';
import { useAdminAuditLogs, useAdminStaff } from '@/entities/admin/hooks';
import type { AuditLog } from '@/entities/admin/types';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { FORMATS } from '@/i18n/formats';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 25;
const ALL = 'all';
const EMPTY_FILTERS: AuditLogFilters = { text: '', from: '', to: '' };

function statusClass(status: number): string {
  if (status >= 500) return 'border-danger-line bg-danger-soft text-danger';
  if (status >= 400) return 'border-warning-line bg-warning-soft text-warning';
  return 'border-success-line bg-success-soft text-success';
}

export default function AuditLogsPage() {
  const t = useTranslations('admin.auditLogs');
  const tCommon = useTranslations('admin.common');
  const { format } = useAdminFormat();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<AuditLogFilters>(EMPTY_FILTERS);
  const [detail, setDetail] = useState<AuditLog | null>(null);
  const text = useDebouncedValue(filters.text);
  const query = useAdminAuditLogs({
    page,
    limit: PAGE_SIZE,
    ...auditLogQuery({ ...filters, text }),
  });
  // Names for the staff who act; customers and visitors stay generic.
  const canSeeStaff = useAdminAccess().can('staff:read');
  const staff = useAdminStaff({ page: 1, limit: 100 }, { enabled: canSeeStaff });
  const staffNames = new Map(
    (staff.data?.data ?? []).map((member) => [member.userId, member.name || member.email]),
  );

  const change = (patch: Partial<AuditLogFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  };
  const hasFilters = Object.values(filters).some(Boolean);
  const logs = query.data?.data ?? [];
  const totalItems = query.data?.pagination.totalItems ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));

  const time = (log: AuditLog) =>
    format.dateTime(new Date(log.createdAt), { ...FORMATS.dateTime.numeric, second: '2-digit' });
  const actor = (log: AuditLog) =>
    (log.userId && staffNames.get(log.userId)) || t(`actor.${log.actorKind}`);

  return (
    <div className="space-y-6">
      <AdminPageHeader title={t('title')} description={t('description')} />

      <Card>
        <CardHeader className="p-4 sm:p-6">
          <section
            className="grid grid-cols-2 items-end gap-3 lg:flex lg:flex-wrap"
            aria-label={t('filters')}
          >
            <div className="relative col-span-2 lg:w-72">
              <Search
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                className="pl-10"
                placeholder={t('actionPlaceholder')}
                aria-label={t('actionPlaceholder')}
                value={filters.text}
                onChange={(event) => change({ text: event.target.value })}
              />
            </div>
            <Select
              value={filters.method ?? ALL}
              onValueChange={(value) =>
                change({ method: value === ALL ? undefined : (value as AuditMethod) })
              }
            >
              <SelectTrigger className="lg:w-44" aria-label={t('methodLabel')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t('allMethods')}</SelectItem>
                {AUDIT_METHODS.map((method) => (
                  <SelectItem key={method} value={method}>
                    {t(`methods.${method}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {canSeeStaff ? (
              <Select
                value={filters.userId ?? ALL}
                onValueChange={(value) => change({ userId: value === ALL ? undefined : value })}
              >
                <SelectTrigger className="lg:w-52" aria-label={t('actorLabel')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t('allActors')}</SelectItem>
                  {(staff.data?.data ?? []).map((member) => (
                    <SelectItem key={member.userId} value={member.userId}>
                      {member.name ? `${member.name} (${member.email})` : member.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            {(['from', 'to'] as const).map((key) => (
              <div key={key} className="min-w-0 space-y-1">
                <Label htmlFor={`audit-${key}`} className="text-xs text-muted-foreground">
                  {t(key === 'from' ? 'startDate' : 'endDate')}
                </Label>
                <Input
                  id={`audit-${key}`}
                  type="date"
                  className="min-w-0 lg:w-40"
                  value={filters[key]}
                  min={key === 'to' ? filters.from || undefined : undefined}
                  max={key === 'from' ? filters.to || undefined : undefined}
                  onChange={(event) => change({ [key]: event.target.value })}
                />
              </div>
            ))}
            {hasFilters ? (
              <Button
                variant="ghost"
                size="sm"
                className="col-span-2 justify-self-start"
                onClick={() => {
                  setFilters(EMPTY_FILTERS);
                  setPage(1);
                }}
              >
                <X className="mr-1 h-4 w-4" aria-hidden="true" />
                {t('clearFilters')}
              </Button>
            ) : null}
          </section>
        </CardHeader>
        <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
          {query.isLoading ? (
            <AdminLoading />
          ) : query.isError && !query.data ? (
            <AdminError error={query.error} onRetry={() => void query.refetch()} />
          ) : logs.length === 0 ? (
            <AdminEmpty message={t('empty')} />
          ) : (
            <>
              <p className="mb-2 text-sm text-muted-foreground" aria-live="polite">
                {t('total', { count: totalItems })}
              </p>
              <Table className="table-cards md:[&_td]:px-2 md:[&_td]:py-2 md:[&_th]:px-2">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('columns.created')}</TableHead>
                    <TableHead>{t('columns.actor')}</TableHead>
                    <TableHead>{t('columns.action')}</TableHead>
                    <TableHead>{t('columns.result')}</TableHead>
                    <TableHead className="hidden xl:table-cell">{t('columns.ip')}</TableHead>
                    <TableHead>
                      <span className="sr-only">{tCommon('actions')}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id} data-testid="audit-log-row">
                      <TableCell className="whitespace-nowrap text-sm">{time(log)}</TableCell>
                      <TableCell data-label={t('columns.actor')} className="text-sm">
                        {actor(log)}
                      </TableCell>
                      <TableCell data-label={t('columns.action')} className="text-sm">
                        <span className="break-all">
                          <span className="mr-2 text-xs font-semibold">{log.method}</span>
                          {auditActionText(log)}
                        </span>
                      </TableCell>
                      <TableCell data-label={t('columns.result')}>
                        <Badge
                          variant="outline"
                          className={cn('font-medium', statusClass(log.status))}
                        >
                          {log.status}
                        </Badge>
                      </TableCell>
                      <TableCell
                        data-label={t('columns.ip')}
                        className="cards-hidden hidden text-sm text-muted-foreground xl:table-cell"
                      >
                        {log.ipAddress ?? '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={t('detailsOf', { action: auditActionText(log) })}
                          onClick={() => setDetail(log)}
                        >
                          {t('details')}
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

      {detail ? (
        <Dialog open onOpenChange={(open) => !open && setDetail(null)}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{t('detailTitle')}</DialogTitle>
              <DialogDescription>
                {actor(detail)} · {time(detail)}
              </DialogDescription>
            </DialogHeader>
            <dl className="space-y-3 text-sm">
              {(
                [
                  ['action', `${detail.method} ${auditActionText(detail)}`],
                  ['path', detail.path],
                  ['result', String(detail.status)],
                  [
                    'resource',
                    [detail.resourceType, detail.resourceId].filter(Boolean).join(' · '),
                  ],
                  ['userId', detail.userId],
                  ['ip', detail.ipAddress],
                  ['userAgent', detail.userAgent],
                  ['requestId', detail.requestId],
                  ['metadata', detail.metadata ? JSON.stringify(detail.metadata, null, 2) : null],
                ] as const
              )
                .filter(([, value]) => Boolean(value))
                .map(([key, value]) => (
                  <div key={key}>
                    <dt className="text-xs text-muted-foreground">{t(`columns.${key}`)}</dt>
                    <dd className="whitespace-pre-wrap break-all">{value}</dd>
                  </div>
                ))}
            </dl>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
