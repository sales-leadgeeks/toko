import { getTranslations } from 'next-intl/server';

import { serverApiGet } from '@/lib/api/server';
import { isMock } from '@/shared/config/isMock';

export const dynamic = 'force-dynamic';

/** Public, so it says only whether the API answers; the reason belongs in the server's logs. */
export default async function HealthPage() {
  const t = await getTranslations('common.health');
  const status = isMock() ? 'mock' : await checkApi();

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <p role="status" className="text-sm text-muted-foreground">
        {t(status)}
      </p>
    </div>
  );
}

async function checkApi(): Promise<'healthy' | 'failed'> {
  try {
    await serverApiGet('/categories');
    return 'healthy';
  } catch (error) {
    console.error('[health] the API is unreachable:', error);
    return 'failed';
  }
}
