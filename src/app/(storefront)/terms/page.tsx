import type { Metadata } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { InfoPage, InfoSection } from '@/components/info-page';
import { staticPageMetadata } from '@/shared/seo/static-page';

export function generateMetadata(): Promise<Metadata> {
  return staticPageMetadata('terms', '/terms');
}

export default function TermsPage() {
  const t = useTranslations('common.legal.terms');
  return (
    <InfoPage title={t('title')} intro={t('intro')}>
      <InfoSection title={t('ordersTitle')}>
        <p>{t('orders')}</p>
      </InfoSection>
      <InfoSection title={t('returnsTitle')}>
        <p>{t.rich('returns', { link: (chunks) => <Link href="/returns">{chunks}</Link> })}</p>
      </InfoSection>
      <InfoSection title={t('supportTitle')}>
        <p>
          {t.rich('support', { link: (chunks) => <Link href="/account/support">{chunks}</Link> })}
        </p>
      </InfoSection>
    </InfoPage>
  );
}
