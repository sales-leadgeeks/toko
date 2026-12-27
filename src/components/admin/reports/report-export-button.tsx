'use client';

import { Download, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { Button } from '@/components/ui/button';
import { useDownloadAdminReportCsv } from '@/entities/admin/hooks';
import type { AdminReportKind, AdminReportRangeParams } from '@/entities/admin/types';
import { useToast } from '@/shared/ui/toast';

/** Downloads one report as CSV for the current range (and category filter, if any). */
export function ReportExportButton({
  report,
  reportLabel,
  params,
  disabled,
}: {
  report: AdminReportKind;
  /** Which report, announced as the button's description. */
  reportLabel: string;
  /** null while the picker range is invalid. */
  params: (Required<AdminReportRangeParams> & { categoryId?: string }) | null;
  disabled?: boolean;
}) {
  const t = useTranslations('admin.reports.export');
  const tCommon = useTranslations('admin.common');
  const { toast } = useToast();
  const download = useDownloadAdminReportCsv();
  const adminErrorMessage = useAdminErrorMessage();
  // The name stays the visible text, so voice control ("click Export CSV") works.
  const descriptionId = useId();

  const handleClick = async () => {
    if (!params) return;
    try {
      const filename = await download.mutateAsync({ report, params });
      toast({ title: t('success', { filename }), variant: 'success' });
    } catch (error) {
      toast({
        title: t('failed'),
        description: adminErrorMessage(error, tCommon('unknownError')),
        variant: 'destructive',
      });
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void handleClick()}
        disabled={disabled || !params || download.isPending}
        aria-describedby={descriptionId}
        aria-busy={download.isPending || undefined}
        data-testid={`report-export-${report}`}
      >
        {download.isPending ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Download className="mr-2 h-4 w-4" aria-hidden="true" />
        )}
        {download.isPending ? t('exporting') : t('button')}
      </Button>
      <span id={descriptionId} className="sr-only">
        {t('label', { report: reportLabel })}
      </span>
    </>
  );
}
