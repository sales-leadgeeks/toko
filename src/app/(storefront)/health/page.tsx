import { getTranslations } from 'next-intl/server';

import { serverCatalogApi } from '@/lib/api/server-catalog';
import { isMock } from '@/shared/config/isMock';

export const dynamic = 'force-dynamic';

export default async function HealthPage() {
  const t = await getTranslations('common.health');
  const isMocked = isMock();

  if (isMocked) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('mock')}</p>
        <pre className="overflow-auto rounded-lg border bg-muted/30 p-4 text-xs">
          {JSON.stringify({ status: 'ok', source: 'msw' }, null, 2)}
        </pre>
      </div>
    );
  }

  const products = await serverCatalogApi
    .getProducts({ limit: 1 })
    .then((response) => response.pagination.totalItems)
    .catch(() => null);

  if (products === null) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-sm text-destructive">{t('failed')}</p>
        <pre className="overflow-auto rounded-lg border bg-muted/30 p-4 text-xs">
          {JSON.stringify({ status: 'error' }, null, 2)}
        </pre>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <p className="text-sm text-muted-foreground">{t('healthy')}</p>
      <pre className="overflow-auto rounded-lg border bg-muted/30 p-4 text-xs">
        {JSON.stringify({ status: 'ok', products }, null, 2)}
      </pre>
    </div>
  );
}
