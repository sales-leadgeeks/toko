'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { useAuth } from '@/components/providers/AuthProvider';
import { SignInRequired } from '@/components/sign-in-required';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { setAccessToken } from '@/lib/api/apiClient';
import { privacyApi, type PrivacyPreferences } from '@/lib/api/services/privacy';
import { hasApiCapability } from '@/shared/config/api-capabilities';
import { BaseSkeleton } from '@/shared/ui/skeletons/BaseSkeleton';
import { useToast } from '@/shared/ui/toast';

const PREFERENCES_KEY = ['account', 'privacy'] as const;

/** Preferences shown as switches, by their key under `account.privacy.preferences`. */
const SWITCHES = [
  'marketingEmails',
  'orderUpdates',
  'securityAlerts',
  'analyticsTracking',
  'dataProcessing',
] as const satisfies ReadonlyArray<keyof PrivacyPreferences>;

export default function PrivacyPage() {
  const t = useTranslations('account.privacy');
  const tCrumb = useTranslations('account.breadcrumb');
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="space-y-6" role="status">
        <BaseSkeleton className="h-7 w-40" />
        <BaseSkeleton className="h-32 w-full" />
        <BaseSkeleton className="h-32 w-full" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <SignInRequired title={t('title')} description={t('guestDescription')} />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Breadcrumbs
        items={[
          { label: tCrumb('home'), href: '/' },
          { label: tCrumb('account'), href: '/account' },
          { label: t('title') },
        ]}
      />
      <div>
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </div>
      {hasApiCapability('privacyPreferences') ? <PreferencesSection /> : null}
      <ExportSection />
      <DeleteSection />
      <p className="text-sm text-muted-foreground">
        {t.rich('policyNote', {
          link: (chunks) => (
            <Link href="/privacy" className="font-medium text-primary underline">
              {chunks}
            </Link>
          ),
        })}
      </p>
    </div>
  );
}

function PreferencesSection() {
  const t = useTranslations('account.privacy');
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const id = useId();
  const [edits, setEdits] = useState<Partial<PrivacyPreferences>>({});
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: PREFERENCES_KEY,
    queryFn: () => privacyApi.getPreferences(),
  });
  const save = useMutation({
    mutationFn: (preferences: PrivacyPreferences) => privacyApi.updatePreferences(preferences),
    onSuccess: (saved) => {
      queryClient.setQueryData(PREFERENCES_KEY, saved);
      setEdits({});
      toast({ variant: 'success', description: t('toast.saved') });
    },
    onError: () => toast({ variant: 'destructive', description: t('toast.saveFailed') }),
  });

  if (isLoading) return <BaseSkeleton className="h-64 w-full" />;

  if (isError || !data) {
    return (
      <section role="alert" className="space-y-3 rounded-2xl border bg-card p-6">
        <p className="text-sm text-destructive">{t('loadFailed')}</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          {t('retry')}
        </Button>
      </section>
    );
  }

  const current = { ...data, ...edits };

  return (
    <section className="space-y-5 rounded-2xl border bg-card p-6">
      <h2 className="text-lg font-semibold">{t('preferences.title')}</h2>
      <ul className="divide-y">
        {SWITCHES.map((key) => (
          <li key={key} className="flex items-center justify-between gap-4 py-4 first:pt-0">
            <div>
              <label htmlFor={`${id}-${key}`} className="cursor-pointer text-sm font-medium">
                {t(`preferences.${key}.label`)}
              </label>
              <p id={`${id}-${key}-hint`} className="text-sm text-muted-foreground">
                {t(`preferences.${key}.description`)}
              </p>
            </div>
            <Switch
              id={`${id}-${key}`}
              aria-describedby={`${id}-${key}-hint`}
              checked={current[key]}
              onCheckedChange={(checked) => setEdits((prev) => ({ ...prev, [key]: checked }))}
            />
          </li>
        ))}
      </ul>
      <Button onClick={() => save.mutate(current)} disabled={save.isPending}>
        {save.isPending ? t('saving') : t('save')}
      </Button>
    </section>
  );
}

function ExportSection() {
  const t = useTranslations('account.privacy');
  const { toast } = useToast();
  const exportData = useMutation({
    mutationFn: () => privacyApi.exportData(),
    onSuccess: (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `toko-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      toast({ variant: 'success', description: t('toast.exported') });
    },
    onError: () => toast({ variant: 'destructive', description: t('toast.exportFailed') }),
  });

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-6">
      <h2 className="text-lg font-semibold">{t('export.title')}</h2>
      <p className="text-sm text-muted-foreground">{t('export.description')}</p>
      <Button
        variant="outline"
        onClick={() => exportData.mutate()}
        disabled={exportData.isPending}
        className="gap-2"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        {exportData.isPending ? t('export.preparing') : t('export.action')}
      </Button>
    </section>
  );
}

function DeleteSection() {
  const t = useTranslations('account.privacy');
  const { toast } = useToast();
  const [isOpen, setOpen] = useState(false);
  const deleteAccount = useMutation({
    mutationFn: () => privacyApi.deleteAccount(),
    onSuccess: () => {
      setAccessToken(null);
      toast({ variant: 'success', description: t('toast.deleted') });
      // Full reload to home so every in-memory client cache of the deleted account is dropped.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- intentional hard navigation
      window.location.href = '/';
    },
    onError: () => {
      setOpen(false);
      toast({ variant: 'destructive', description: t('toast.deleteFailed') });
    },
  });

  return (
    <section className="space-y-3 rounded-2xl border border-destructive/40 bg-card p-6">
      <h2 className="text-lg font-semibold">{t('delete.title')}</h2>
      <p className="text-sm text-muted-foreground">{t('delete.description')}</p>
      <Button variant="destructive" onClick={() => setOpen(true)} className="gap-2">
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        {t('delete.action')}
      </Button>

      <Dialog open={isOpen} onOpenChange={(open) => !deleteAccount.isPending && setOpen(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('delete.confirmTitle')}</DialogTitle>
            <DialogDescription>{t('delete.confirmDescription')}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={deleteAccount.isPending}
            >
              {t('delete.cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteAccount.mutate()}
              disabled={deleteAccount.isPending}
            >
              {deleteAccount.isPending ? t('delete.deleting') : t('delete.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
