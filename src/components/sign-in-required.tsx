'use client';

import { LockKeyhole } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { useAuth } from '@/components/providers/AuthProvider';
import { SessionUnknown } from '@/components/session-unknown';
import { Button } from '@/components/ui/button';
import { withRedirectParam } from '@/shared/lib/use-redirect-param';

interface SignInRequiredProps {
  title: string;
  description: string;
}

/**
 * The whole page for a signed-out visitor; signing in leads back to this page. Somebody whose stored
 * session could not be checked is asked to retry instead.
 */
export function SignInRequired({ title, description }: SignInRequiredProps) {
  const t = useTranslations('auth.guard');
  const pathname = usePathname();
  const { isSessionUnknown } = useAuth();
  // After mounting: while a link is being followed, the address bar still shows the page before.
  const [search, setSearch] = useState('');
  useEffect(() => setSearch(window.location.search), [pathname]);
  const target = `${pathname ?? '/'}${search}`;

  if (isSessionUnknown) return <SessionUnknown />;

  return (
    <div className="mx-auto max-w-xl py-16 text-center">
      <LockKeyhole className="mx-auto mb-4 h-10 w-10 text-muted-foreground" aria-hidden="true" />
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-muted-foreground">{description}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href={withRedirectParam('/login', target) as Route}>{t('signIn')}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={withRedirectParam('/register', target) as Route}>{t('createAccount')}</Link>
        </Button>
      </div>
    </div>
  );
}
