'use client';

import { LockKeyhole } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useAuth } from '@/components/providers/AuthProvider';
import { SessionUnknown } from '@/components/session-unknown';
import { Button } from '@/components/ui/button';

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
  const redirect = pathname ? `?redirect=${encodeURIComponent(pathname)}` : '';

  if (isSessionUnknown) return <SessionUnknown />;

  return (
    <div className="mx-auto max-w-xl py-16 text-center">
      <LockKeyhole className="mx-auto mb-4 h-10 w-10 text-muted-foreground" aria-hidden="true" />
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-muted-foreground">{description}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href={`/login${redirect}` as Route}>{t('signIn')}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/register">{t('createAccount')}</Link>
        </Button>
      </div>
    </div>
  );
}
