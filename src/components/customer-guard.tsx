'use client';

import { LockKeyhole } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import type { ReactNode } from 'react';

import { useOptionalAuth } from '@/components/providers/AuthProvider';
import { SessionUnknown } from '@/components/session-unknown';

interface CustomerGuardProps {
  children: ReactNode;
  /** The page's own placeholder while the session is checked, so the page does not jump after it. */
  fallback?: ReactNode;
}

export function CustomerGuard({ children, fallback }: CustomerGuardProps) {
  const auth = useOptionalAuth();

  // The root app always has AuthProvider. This fallback keeps isolated page
  // renders (for example unit tests of the order detail) usable.
  if (!auth) {
    return <>{children}</>;
  }

  if (auth.isSessionUnknown) return <SessionUnknown />;

  return (
    <CustomerGuardWithAuth
      isAuthenticated={auth.isAuthenticated}
      isLoading={auth.isLoading}
      fallback={fallback}
    >
      {children}
    </CustomerGuardWithAuth>
  );
}

function CustomerGuardWithAuth({
  children,
  fallback,
  isAuthenticated,
  isLoading,
}: CustomerGuardProps & {
  isAuthenticated: boolean;
  isLoading: boolean;
}) {
  const t = useTranslations('auth.guard');
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      // Read from the address bar: `useSearchParams` would force every guarded page into Suspense.
      const target = `${pathname}${window.location.search}`;
      router.replace(`/login?redirect=${encodeURIComponent(target)}`);
    }
  }, [isAuthenticated, isLoading, pathname, router]);

  if (isLoading && fallback) return <>{fallback}</>;

  if (isLoading || !isAuthenticated) {
    return (
      <div className="premium-surface mx-auto flex min-h-[44vh] max-w-md flex-col items-center justify-center gap-4 rounded-3xl p-8 text-center">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-primary">
          <LockKeyhole className="h-5 w-5" />
        </span>
        <div>
          <p className="font-display text-2xl">{t('title')}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t('description')}</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
