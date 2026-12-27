import type { Metadata } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { InfoPage, InfoSection } from '@/components/info-page';
import { staticPageMetadata } from '@/shared/seo/static-page';

export function generateMetadata(): Promise<Metadata> {
  return staticPageMetadata('faq', '/faq');
}

/** Every answer describes what the store does today; change it together with the behaviour. */
const TOPICS = [
  { key: 'ordering', questions: ['how', 'account', 'variant', 'voucher'] },
  { key: 'payment', questions: ['deadline', 'retry', 'cancel', 'invoice'] },
  { key: 'delivery', questions: ['cost', 'tracking', 'problem'] },
  { key: 'returns', questions: ['request', 'status'] },
  { key: 'accountTopic', questions: ['restock', 'password', 'data'] },
] as const;

const LINKS = {
  orders: '/account/orders',
  returns: '/returns',
  support: '/account/support',
  vouchers: '/vouchers',
  privacy: '/account/privacy',
  reset: '/forgot-password',
  favorites: '/favorites',
} as const;

function linkTag(href: (typeof LINKS)[keyof typeof LINKS]) {
  return function FaqLink(chunks: ReactNode) {
    return <Link href={href}>{chunks}</Link>;
  };
}

const TAGS = {
  orders: linkTag(LINKS.orders),
  returns: linkTag(LINKS.returns),
  support: linkTag(LINKS.support),
  vouchers: linkTag(LINKS.vouchers),
  privacy: linkTag(LINKS.privacy),
  reset: linkTag(LINKS.reset),
  favorites: linkTag(LINKS.favorites),
};

export default function FaqPage() {
  const t = useTranslations('common.info.faq');
  const answer = (key: string) => t.rich(key as never, TAGS as never);

  return (
    <InfoPage title={t('title')} intro={t('intro')}>
      {TOPICS.map(({ key, questions }) => (
        <section key={key} className="space-y-2" aria-labelledby={`faq-${key}`}>
          <h2 id={`faq-${key}`} className="text-xl font-semibold">
            {t(`${key}.title`)}
          </h2>
          <div className="divide-y border-y">
            {questions.map((question) => (
              <details key={question} className="group">
                <summary className="cursor-pointer py-4 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {t(`${key}.${question}.question` as never)}
                </summary>
                <p className="max-w-prose pb-5 leading-7 text-foreground/90 [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4">
                  {answer(`${key}.${question}.answer`)}
                </p>
              </details>
            ))}
          </div>
        </section>
      ))}
      <InfoSection title={t('more.title')}>
        <p>{answer('more.answer')}</p>
      </InfoSection>
    </InfoPage>
  );
}
