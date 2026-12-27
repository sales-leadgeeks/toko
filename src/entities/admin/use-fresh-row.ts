import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { useToast } from '@/shared/ui/toast';

/**
 * Reads a list row again before it is edited. The API replaces the whole record, so a dialog filled
 * from a list that was loaded earlier would undo what a colleague changed since. Returns null, after
 * telling the user, when the row is gone or cannot be read.
 */
export function useFreshRow<T extends { id: string }>(load: (row: T) => Promise<T | undefined>) {
  const t = useTranslations('admin.common');
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();
  const isReading = useRef(false);
  const [readingId, setReadingId] = useState<string | null>(null);

  const read = async (row: T): Promise<T | null> => {
    if (isReading.current) return null;
    isReading.current = true;
    setReadingId(row.id);
    const fail = (description: string) => {
      toast({ title: t('openFailed'), description, variant: 'destructive' });
      return null;
    };
    try {
      return (await load(row)) ?? fail(t('rowGone'));
    } catch (error) {
      return fail(adminErrorMessage(error, t('unknownError')));
    } finally {
      isReading.current = false;
      setReadingId(null);
    }
  };

  return { read, readingId };
}
