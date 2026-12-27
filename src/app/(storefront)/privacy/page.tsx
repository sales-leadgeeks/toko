import type { Metadata } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { InfoPage, InfoSection } from '@/components/info-page';
import { staticPageMetadata } from '@/shared/seo/static-page';

export function generateMetadata(): Promise<Metadata> {
  return staticPageMetadata('privacy', '/privacy');
}

export default function PrivacyPolicyPage() {
  const t = useTranslations('common.legal.privacy');
  return (
    <InfoPage title={t('title')} intro={t('intro')}>
      <InfoSection title={t('storedTitle')}>
        <p>{t('stored')}</p>
      </InfoSection>
      <InfoSection title={t('controlTitle')}>
        <p>
          {t.rich('control', { link: (chunks) => <Link href="/account/privacy">{chunks}</Link> })}
        </p>
      </InfoSection>
      <InfoSection title={t('contactTitle')}>
        <p>
          {t.rich('contact', { link: (chunks) => <Link href="/account/support">{chunks}</Link> })}
        </p>
      </InfoSection>
    </InfoPage>
  );
}
