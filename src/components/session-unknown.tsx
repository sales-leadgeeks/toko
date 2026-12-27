'use client';

import { useTranslations } from 'next-intl';

import { useAuth } from '@/components/providers/AuthProvider';
import { QueryError } from '@/shared/ui/QueryError';

/** Stands in for a page that needs a user while the stored session could not be checked. */
export function SessionUnknown() {
  const t = useTranslations('auth.guard');
  const { sessionError, retrySession } = useAuth();
  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <QueryError title={t('unknownTitle')} error={sessionError} onRetry={retrySession} />
    </div>
  );
}
