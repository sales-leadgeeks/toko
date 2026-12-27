import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { CookiePreferencesButton } from '@/components/cookie-preferences-button';
import { Container } from '@/components/layout/container';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { NewsletterSignup } from '@/components/newsletter-signup';
import { ThemeSelector } from '@/components/ThemeProvider';

const GROUPS: ReadonlyArray<{
  key: 'quickLinks' | 'legal';
  links: ReadonlyArray<readonly [key: string, href: Route]>;
}> = [
  {
    key: 'quickLinks',
    links: [
      ['products', '/products'],
      ['vouchers', '/vouchers'],
      ['faq', '/faq'],
      ['support', '/account/support'],
      ['contact', '/contact'],
      ['about', '/about'],
    ],
  },
  {
    key: 'legal',
    links: [
      ['privacy', '/privacy'],
      ['terms', '/terms'],
      ['shipping', '/shipping'],
      ['returns', '/returns'],
    ],
  },
];

export function Footer() {
  const t = useTranslations('footer');

  return (
    <footer className="border-t bg-muted/30 pb-24 text-sm text-muted-foreground md:pb-0">
      <Container className="py-12">
        <div className="grid grid-cols-2 gap-8 lg:grid-cols-3">
          <div className="col-span-2 lg:col-span-1">
            <NewsletterSignup />
          </div>

          {GROUPS.map((group) => (
            <nav key={group.key} aria-labelledby={`footer-${group.key}`} className="space-y-4">
              <h2 id={`footer-${group.key}`} className="font-semibold text-foreground">
                {t(`${group.key}.title`)}
              </h2>
              <ul className="space-y-1">
                {group.links.map(([key, href]) => (
                  <li key={key}>
                    <Link href={href} className="inline-block py-1 hover:text-foreground">
                      {t(`${group.key}.${key}` as never)}
                    </Link>
                  </li>
                ))}
                {group.key === 'legal' ? (
                  <li>
                    <CookiePreferencesButton className="inline-block py-1 text-left hover:text-foreground" />
                  </li>
                ) : null}
              </ul>
            </nav>
          ))}
        </div>
      </Container>

      <Container className="border-t py-6">
        <div className="mb-4 flex items-center gap-2 sm:hidden">
          <LanguageSwitcher />
          <ThemeSelector />
        </div>
        <p>{t('copyright', { year: new Date().getFullYear() })}</p>
      </Container>
    </footer>
  );
}
