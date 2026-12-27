import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import AboutPage from '@/app/(storefront)/about/page';
import ContactPage from '@/app/(storefront)/contact/page';
import FaqPage from '@/app/(storefront)/faq/page';
import PrivacyPolicyPage from '@/app/(storefront)/privacy/page';
import ShippingPolicyPage from '@/app/(storefront)/shipping/page';
import TermsPage from '@/app/(storefront)/terms/page';
import { Footer } from '@/components/layout/footer';

vi.mock('@/components/ThemeProvider', () => ({ ThemeSelector: () => null }));
vi.mock('@/components/layout/language-switcher', () => ({ LanguageSwitcher: () => null }));

const PAGES = [
  ['faq', FaqPage],
  ['contact', ContactPage],
  ['about', AboutPage],
  ['terms', TermsPage],
  ['privacy', PrivacyPolicyPage],
  ['shipping', ShippingPolicyPage],
  ['footer', Footer],
] as const;

const exists = (href: string) =>
  existsSync(join(process.cwd(), 'src/app/(storefront)', href, 'page.tsx'));

describe.each(['id', 'en'] as const)('information pages in %s', (locale) => {
  it.each(PAGES)('%s only links to pages that exist', (_, Page) => {
    const { container } = renderWithIntl(<Page />, { locale });

    const hrefs = [...container.querySelectorAll('a')].map((link) => link.getAttribute('href'));
    expect(hrefs.length).toBeGreaterThan(0);
    // No invented address, phone or email: help goes through the Help Center.
    for (const href of hrefs) expect(href && exists(href), String(href)).toBe(true);
  });

  it.each(PAGES.filter(([name]) => name !== 'footer'))('%s has one main heading', (_, Page) => {
    renderWithIntl(<Page />, { locale });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});

describe('questions and answers', () => {
  it('answers in place', () => {
    renderWithIntl(<FaqPage />);
    const question = screen.getByText('Bisakah saya membatalkan pesanan?');
    const entry = question.closest('details')!;
    expect(within(entry).getByText(/selama pesanan belum dibayar/)).toBeInTheDocument();
  });
});
