'use client';

import { ArrowUp, ArrowDown, Minus, Plus, Loader2, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations, type DateTimeFormatOptions } from 'next-intl';
import { useState } from 'react';

import { useLoyaltyTransactionsQuery } from '../hooks';
import type { LoyaltyTransaction } from '../types';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { useFormat } from '@/shared/i18n/use-format';

const TRANSACTION_TYPE_STYLES: Record<
  LoyaltyTransaction['type'],
  { color: string; icon: React.ReactNode }
> = {
  earned: {
    color: 'text-success bg-success-soft border-success-line',
    icon: <ArrowUp className="h-3 w-3" />,
  },
  redeemed: {
    color: 'text-info bg-info-soft border-info-line',
    icon: <ArrowDown className="h-3 w-3" />,
  },
  expired: {
    color: 'text-danger bg-danger-soft border-danger-line',
    icon: <Minus className="h-3 w-3" />,
  },
  adjusted: {
    color: 'text-info bg-info-soft border-info-line',
    icon: <Plus className="h-3 w-3" />,
  },
  bonus: {
    color: 'text-warning bg-warning-soft border-warning-line',
    icon: <Plus className="h-3 w-3" />,
  },
};

interface TransactionHistoryProps {
  className?: string;
}

const TRANSACTION_DATE: DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};

const PAGE_SIZE = 10;

export function TransactionHistory({ className }: TransactionHistoryProps) {
  const t = useTranslations('account.loyalty');
  const fmt = useFormat();
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, error, refetch } = useLoyaltyTransactionsQuery({
    page,
    pageSize: PAGE_SIZE,
  });
  const transactions = data?.data ?? [];
  const meta = data?.meta;

  if (isLoading) {
    return (
      <div className={cn('space-y-4', className)}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[200px]">{t('table.date')}</TableHead>
              <TableHead>{t('table.type')}</TableHead>
              <TableHead>{t('table.description')}</TableHead>
              <TableHead className="w-[120px] text-right">{t('table.points')}</TableHead>
              <TableHead className="w-[120px] text-right">{t('table.balance')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: 5 }).map((_, i) => (
              <TableRow key={i}>
                <TableCell>
                  <Skeleton className="h-4 w-[120px]" />
                </TableCell>
                <TableCell>
                  <Skeleton className="h-4 w-[80px]" />
                </TableCell>
                <TableCell>
                  <Skeleton className="h-4 w-full" />
                </TableCell>
                <TableCell className="text-right">
                  <Skeleton className="h-4 w-[60px]" />
                </TableCell>
                <TableCell className="text-right">
                  <Skeleton className="h-4 w-[60px]" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div
        className={cn(
          'rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive',
          className,
        )}
      >
        {t('history.loadFailed')}{' '}
        <Button variant="link" size="sm" onClick={() => void refetch()} className="h-auto p-0">
          {t('retry')}
        </Button>
      </div>
    );
  }

  return (
    <div className={cn('space-y-4', className)}>
      <h2 className="text-lg font-semibold">{t('history.title')}</h2>

      {transactions.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-muted-foreground">{t('history.empty')}</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border/60">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[200px]">{t('table.date')}</TableHead>
                <TableHead>{t('table.type')}</TableHead>
                <TableHead>{t('table.description')}</TableHead>
                <TableHead className="w-[120px] text-right">{t('table.points')}</TableHead>
                <TableHead className="w-[120px] text-right">{t('table.balance')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.map((transaction) => {
                const style = TRANSACTION_TYPE_STYLES[transaction.type];
                const isPositive = transaction.points > 0;
                return (
                  <TableRow key={transaction.id}>
                    <TableCell className="text-sm text-muted-foreground">
                      {fmt.date(transaction.createdAt, TRANSACTION_DATE)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={cn('gap-1', style.color)}>
                        {style.icon}
                        {t(`history.types.${transaction.type}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      <p className="font-medium">{transaction.description}</p>
                    </TableCell>
                    <TableCell
                      className={cn(
                        'text-right text-sm font-medium tabular-nums',
                        isPositive ? 'text-success' : 'text-danger',
                      )}
                    >
                      {isPositive ? '+' : ''}
                      {fmt.number(transaction.points)}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums text-muted-foreground">
                      {fmt.number(transaction.balance)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {meta && meta.totalPages && meta.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border/50 p-4">
              <span className="text-sm text-muted-foreground">
                {t('history.showing', {
                  from: (page - 1) * PAGE_SIZE + 1,
                  to: Math.min(page * PAGE_SIZE, meta.total ?? 0),
                  total: meta.total ?? 0,
                })}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(page - 1)}
                  disabled={page <= 1 || isFetching}
                  aria-label={t('history.previousPage')}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <span className="px-3 text-sm text-muted-foreground">
                  {t('history.pageOf', { page: page, total: meta.totalPages })}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(page + 1)}
                  disabled={page >= meta.totalPages || isFetching}
                  aria-label={t('history.nextPage')}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {isFetching && (
        <div className="flex justify-center py-4">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      )}
    </div>
  );
}
