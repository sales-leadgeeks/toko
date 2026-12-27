'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { useErrorMessage } from '@/shared/lib/error-messages';

interface QueryErrorProps {
  error: unknown;
  onRetry: () => void;
  /** What failed to load; the reason and the retry follow it. */
  title?: string;
  className?: string;
}

/** The standard "could not load" state of a query: what failed, why, and a retry. */
export function QueryError({ error, onRetry, title, className }: QueryErrorProps) {
  const t = useTranslations('errors.route');
  const errorMessage = useErrorMessage();
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm',
        className,
      )}
    >
      <div className="space-y-1">
        <p className="font-medium text-foreground">{title ?? t('title')}</p>
        <p className="text-muted-foreground">{errorMessage(error)}</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-11 items-center rounded-md border border-input bg-background px-4 font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {t('retry')}
      </button>
    </div>
  );
}
