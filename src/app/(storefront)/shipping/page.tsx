import type { Metadata } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { InfoPage, InfoSection } from '@/components/info-page';
import { staticPageMetadata } from '@/shared/seo/static-page';

export function generateMetadata(): Promise<Metadata> {
  return staticPageMetadata('shipping', '/shipping');
}

export default function ShippingPolicyPage() {
  const t = useTranslations('common.legal.shipping');
  return (
    <InfoPage title={t('title')} intro={t('intro')}>
      <InfoSection title={t('trackingTitle')}>
        <p>{t('tracking')}</p>
      </InfoSection>
      <InfoSection title={t('issuesTitle')}>
        <p>
          {t.rich('issues', { link: (chunks) => <Link href="/account/support">{chunks}</Link> })}
        </p>
      </InfoSection>
    </InfoPage>
  );
}
