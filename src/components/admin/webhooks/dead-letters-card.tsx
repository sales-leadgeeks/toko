'use client';

import { Repeat } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { AdminEmpty, AdminError, AdminLoading, AdminPagination } from '@/components/admin/admin-ui';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAdminDeadLetterQueue, useReplayDeadLetter } from '@/entities/admin/hooks';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import { useToast } from '@/shared/ui/toast';

const PAGE_SIZE = 25;

/** Background jobs (emails, webhook deliveries) that failed for good, with a way to run them again. */
export function DeadLettersCard() {
  const t = useTranslations('admin.webhooks.deadLetters');
  const tCommon = useTranslations('admin.common');
  const { date } = useAdminFormat();
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();
  const [page, setPage] = useState(1);
  const query = useAdminDeadLetterQueue({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  const replay = useReplayDeadLetter();
  const entries = query.data?.data ?? [];
  const totalPages = Math.max(1, Math.ceil((query.data?.total ?? 0) / PAGE_SIZE));
  // Replaying the last entries of a later page leaves `page` past the end.
  if (query.data && !query.isFetching && page > totalPages) setPage(totalPages);

  const kindLabel = (kind: string) => {
    const key = `kinds.${kind.replace(/-/g, '_')}`;
    return t.has(key as never) ? t(key as never) : t('kinds.other');
  };

  const run = async (ids: string[]) => {
    try {
      const result = await replay.mutateAsync(ids);
      const failed = Object.keys(result.failed ?? {}).length;
      toast({
        title: t('replayed', { count: result.replayed?.length ?? 0 }),
        description: failed > 0 ? t('replayFailedCount', { count: failed }) : undefined,
        variant: failed > 0 ? 'destructive' : 'success',
      });
    } catch (error) {
      toast({
        title: t('replayFailed'),
        description: adminErrorMessage(error, tCommon('unknownError')),
        variant: 'destructive',
      });
    }
  };

  return (
    <Card data-testid="admin-dead-letters">
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <CardTitle as="h2">{t('title')}</CardTitle>
          <CardDescription>{t('description')}</CardDescription>
        </div>
        {entries.length > 1 ? (
          <Button
            variant="outline"
            size="sm"
            disabled={replay.isPending}
            onClick={() => void run(entries.map((entry) => entry.id))}
          >
            <Repeat className="mr-2 h-4 w-4" aria-hidden="true" />
            {t('replayPage')}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent>
        {query.isLoading ? (
          <AdminLoading />
        ) : query.isError && !query.data ? (
          <AdminError error={query.error} onRetry={() => void query.refetch()} />
        ) : entries.length === 0 ? (
          <AdminEmpty message={t('empty')} />
        ) : (
          <>
            <Table className="table-cards">
              <TableHeader>
                <TableRow>
                  <TableHead>{t('columns.kind')}</TableHead>
                  <TableHead>{t('columns.attempts')}</TableHead>
                  <TableHead>{t('columns.error')}</TableHead>
                  <TableHead>{t('columns.failedAt')}</TableHead>
                  <TableHead className="text-right">{tCommon('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((entry) => (
                  <TableRow key={entry.id} data-testid="dead-letter-row">
                    <TableCell className="font-medium">{kindLabel(entry.kind)}</TableCell>
                    <TableCell data-label={t('columns.attempts')} className="tabular-nums">
                      {entry.attempts}
                    </TableCell>
                    <TableCell data-label={t('columns.error')} className="text-sm">
                      <span className="break-words">{entry.lastError ?? '-'}</span>
                    </TableCell>
                    <TableCell
                      data-label={t('columns.failedAt')}
                      className="whitespace-nowrap text-sm text-muted-foreground"
                    >
                      {date(entry.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={replay.isPending}
                        onClick={() => void run([entry.id])}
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
