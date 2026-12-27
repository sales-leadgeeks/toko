import type { Metadata } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { InfoPage, InfoSection } from '@/components/info-page';
import { staticPageMetadata } from '@/shared/seo/static-page';

export function generateMetadata(): Promise<Metadata> {
  return staticPageMetadata('about', '/about');
}

/**
 * Only what the app itself can vouch for. Company name, address and history have to come from
 * the store's owner (see docs/OPERATOR_TODO.md).
 */
export default function AboutPage() {
  const t = useTranslations('common.info.about');

  return (
    <InfoPage title={t('title')} intro={t('intro')}>
      <InfoSection title={t('shopping.title')}>
        <p>{t('shopping.text')}</p>
      </InfoSection>
      <InfoSection title={t('reviews.title')}>
        <p>{t('reviews.text')}</p>
      </InfoSection>
      <InfoSection title={t('help.title')}>
        <p>
          {t.rich('help.text', {
            faq: (chunks) => <Link href="/faq">{chunks}</Link>,
            contact: (chunks) => <Link href="/contact">{chunks}</Link>,
          })}
        </p>
      </InfoSection>
    </InfoPage>
  );
}
