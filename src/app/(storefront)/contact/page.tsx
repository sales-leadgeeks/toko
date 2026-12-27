import type { Metadata } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { InfoPage, InfoSection } from '@/components/info-page';
import { Button } from '@/components/ui/button';
import { staticPageMetadata } from '@/shared/seo/static-page';

export function generateMetadata(): Promise<Metadata> {
  return staticPageMetadata('contact', '/contact');
}

export default function ContactPage() {
  const t = useTranslations('common.info.contact');

  return (
    <InfoPage title={t('title')} intro={t('intro')}>
      <Button asChild size="lg">
        <Link href="/account/support">{t('openTicket')}</Link>
      </Button>
      <InfoSection title={t('before.title')}>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            {t.rich('before.order', {
              link: (chunks) => <Link href="/account/orders">{chunks}</Link>,
            })}
          </li>
          <li>
            {t.rich('before.return', { link: (chunks) => <Link href="/returns">{chunks}</Link> })}
          </li>
          <li>{t.rich('before.faq', { link: (chunks) => <Link href="/faq">{chunks}</Link> })}</li>
        </ul>
      </InfoSection>
      <InfoSection title={t('ticket.title')}>
        <p>{t('ticket.text')}</p>
      </InfoSection>
    </InfoPage>
  );
}
