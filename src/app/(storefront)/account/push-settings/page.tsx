'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { LazyWrapper, LazyPushPreferencesCard } from '@/components/lazy-components';
import { useAuth } from '@/components/providers/AuthProvider';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/shared/ui/EmptyState';

export default function PushSettingsPage() {
  const t = useTranslations('account');
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Breadcrumbs
          items={[
            { label: t('breadcrumb.home'), href: '/' },
            { label: t('breadcrumb.account'), href: '/account' },
            { label: t('breadcrumb.pushSettings') },
          ]}
        />
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="h-8 w-1/3 animate-pulse" />
              <CardDescription className="h-4 w-1/2 animate-pulse" />
            </CardHeader>
            <CardContent>
              <div className="h-64 animate-pulse rounded bg-muted" />
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="space-y-6">
        <Breadcrumbs
          items={[
            { label: t('breadcrumb.home'), href: '/' },
            { label: t('breadcrumb.account'), href: '/account' },
            { label: t('breadcrumb.pushSettings') },
          ]}
        />
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <EmptyState
            icon={<Bell aria-hidden="true" />}
            title={t('push.guestTitle')}
            description={t('push.guestDescription')}
          />
          <div className="mt-4 flex gap-3">
            <Link
              href="/login"
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              {t('push.signIn')}
            </Link>
            <Link
              href="/register"
              className="rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
            >
              {t('push.register')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: t('breadcrumb.home'), href: '/' },
          { label: t('breadcrumb.account'), href: '/account' },
          { label: t('breadcrumb.pushSettings') },
        ]}
      />

      <div className="max-w-3xl space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">{t('push.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('push.description')}</p>
        </div>

        <LazyWrapper>
          <LazyPushPreferencesCard />
        </LazyWrapper>
      </div>
    </div>
  );
}
