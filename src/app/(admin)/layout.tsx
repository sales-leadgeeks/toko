import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: 'admin.meta' });

  return {
    title: t('title'),
    robots: { index: false, follow: false },
  };
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  return (
    // The root layout leaves the admin texts out of the storefront's pages.
    <NextIntlClientProvider messages={await getMessages()}>
      <AdminShell>{children}</AdminShell>
    </NextIntlClientProvider>
  );
}
