'use client';

import { RefreshCw, WifiOff, Home } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { Button } from '@/components/ui/button';

export default function OfflinePage() {
  const t = useTranslations('common.offlinePage');
  useEffect(() => {
    // Attempt to reload when back online
    const handleOnline = () => {
      window.location.reload();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md space-y-6 text-center">
        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-muted">
          <WifiOff className="h-12 w-12 text-muted-foreground" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-foreground">{t('title')}</h1>
          <p className="text-lg text-muted-foreground">{t('description')}</p>
        </div>
        <p className="text-sm text-muted-foreground">{t('autoRefresh')}</p>
        <div className="flex flex-col gap-3">
          <Button onClick={() => window.location.reload()} className="w-full" size="lg">
            <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
            {t('retry')}
          </Button>
          <Button variant="outline" asChild className="w-full" size="lg">
            <Link href="/">
              <Home className="mr-2 h-4 w-4" aria-hidden="true" />
              {t('home')}
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
