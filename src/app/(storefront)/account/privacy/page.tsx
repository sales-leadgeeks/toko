'use client';

import { Cookie, Database, Download, Loader2, Mail, Trash2, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { DeleteAccountDialog } from './_components/DeleteAccountDialog';

import { useAuth } from '@/components/providers/AuthProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  useExportData,
  usePrivacyPreferencesQuery,
  useUpdatePrivacyPreferences,
} from '@/entities/privacy/hooks';
import type { PrivacyPreferences } from '@/lib/api/services/privacy';
import { hasApiCapability } from '@/shared/config/api-capabilities';
import { openConsentDialog } from '@/shared/consent/store';
import { useErrorMessage } from '@/shared/lib/error-messages';
import { QueryError } from '@/shared/ui/QueryError';
import { useToast } from '@/shared/ui/toast';

export default function PrivacyPage() {
  const t = useTranslations('account.privacy');
  const tAccount = useTranslations('account');
  const { user, isAuthenticated, isLoading } = useAuth();
  const preferencesQuery = usePrivacyPreferencesQuery(isAuthenticated);

  if (isLoading) return <PrivacySkeleton />;

  if (!isAuthenticated || !user) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('guestDescription')}</p>
        </div>
        <Button asChild>
          <Link href="/login?redirect=/account/privacy">{tAccount('login')}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('description')}</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/account">{tAccount('backToAccount')}</Link>
        </Button>
      </div>

      {preferencesQuery.data ? (
        <PreferencesForm saved={preferencesQuery.data} />
      ) : preferencesQuery.error ? (
        <QueryError
          title={t('loadFailed')}
          error={preferencesQuery.error}
          onRetry={() => void preferencesQuery.refetch()}
        />
      ) : (
        <PrivacySkeleton />
      )}

      <CookieCard />
      <DataRightsCard email={user.email} />
    </div>
  );
}

function PrivacySkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

type BooleanPreference = {
  [K in keyof PrivacyPreferences]: PrivacyPreferences[K] extends boolean ? K : never;
}[keyof PrivacyPreferences];

function PreferencesForm({ saved }: { saved: PrivacyPreferences }) {
  const t = useTranslations('account.privacy');
  const { toast } = useToast();
  const errorMessage = useErrorMessage();
  const update = useUpdatePrivacyPreferences();
  // Only what the user touched, so a refetch cannot overwrite an unsaved change.
  const [changes, setChanges] = useState<Partial<PrivacyPreferences>>({});
  const current = { ...saved, ...changes };

  const switchProps = (key: BooleanPreference) => ({
    checked: current[key],
    onCheckedChange: (checked: boolean) => setChanges({ ...changes, [key]: checked }),
  });

  const save = () =>
    update.mutate(current, {
      onSuccess: () => {
        setChanges({});
        toast({ variant: 'success', description: t('toast.saved') });
      },
      onError: (error) =>
        toast({
          variant: 'destructive',
          title: t('toast.saveFailed'),
          description: errorMessage(error),
        }),
    });

  return (
    <>
      {hasApiCapability('emailPreferences') ? (
        <SettingsCard
          icon={Mail}
          title={t('communication.title')}
          description={t('communication.description')}
        >
          <PreferenceRow
            label={t('communication.marketing')}
            description={t('communication.marketingDescription')}
            switchLabel={t('communication.marketingLabel')}
            {...switchProps('marketingEmails')}
          />
          <PreferenceRow
            label={t('communication.orders')}
            description={t('communication.ordersDescription')}
            switchLabel={t('communication.ordersLabel')}
            {...switchProps('orderUpdates')}
          />
          <PreferenceRow
            label={t('communication.security')}
            description={t('communication.securityDescription')}
            switchLabel={t('communication.securityLabel')}
            {...switchProps('securityAlerts')}
          />
        </SettingsCard>
      ) : null}

      <SettingsCard icon={Database} title={t('data.title')} description={t('data.description')}>
        <PreferenceRow
          label={t('data.essential')}
          description={t('data.essentialDescription')}
          switchLabel={t('data.essentialLabel')}
          checked
          disabled
        />
        <PreferenceRow
          label={t('data.analytics')}
          description={t('data.analyticsDescription')}
          switchLabel={t('data.analyticsLabel')}
          {...switchProps('analyticsTracking')}
        />
        <PreferenceRow
          label={t('data.personalization')}
          description={t('data.personalizationDescription')}
          switchLabel={t('data.personalizationLabel')}
          {...switchProps('dataProcessing')}
        />
      </SettingsCard>

      <div className="flex justify-end">
        <Button onClick={save} disabled={update.isPending} className="w-full sm:w-auto">
          {update.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          ) : null}
          {update.isPending ? t('saving') : t('save')}
        </Button>
      </div>
    </>
  );
}

function CookieCard() {
  const t = useTranslations('account.privacy.cookies');
  return (
    <SettingsCard icon={Cookie} title={t('title')} description={t('description')}>
      <Button variant="outline" onClick={openConsentDialog}>
        {t('manage')}
      </Button>
    </SettingsCard>
  );
}

function DataRightsCard({ email }: { email: string }) {
  const t = useTranslations('account.privacy');
  const { toast } = useToast();
  const errorMessage = useErrorMessage();
  const exportData = useExportData();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const download = () =>
    exportData.mutate(undefined, {
      onSuccess: () => toast({ variant: 'success', description: t('toast.exported') }),
      onError: (error) =>
        toast({
          variant: 'destructive',
          title: t('toast.exportFailed'),
          description: errorMessage(error),
        }),
    });

  return (
    <SettingsCard icon={Download} title={t('rights.title')} description={t('rights.description')}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Button
          variant="outline"
          className="flex h-auto flex-col items-start gap-1 whitespace-normal py-4 text-left"
          onClick={download}
          disabled={exportData.isPending}
        >
          <span className="flex items-center gap-2 font-medium">
            {exportData.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4" aria-hidden="true" />
            )}
            {t('rights.export')}
          </span>
          <span className="text-sm text-muted-foreground">{t('rights.exportDescription')}</span>
        </Button>
        <Button
          variant="outline"
          className="flex h-auto flex-col items-start gap-1 whitespace-normal border-destructive/50 py-4 text-left hover:bg-destructive/10"
          onClick={() => setIsDeleteOpen(true)}
        >
          <span className="flex items-center gap-2 font-medium text-destructive">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {t('rights.delete')}
          </span>
          <span className="text-sm text-muted-foreground">{t('rights.deleteDescription')}</span>
        </Button>
      </div>
      <div className="rounded-lg border bg-muted/30 p-4 text-sm">
        <p className="mb-2 font-medium">{t('rights.listTitle')}</p>
        <ul className="list-inside list-disc space-y-1 text-muted-foreground">
          <li>{t('rights.access')}</li>
          <li>{t('rights.rectify')}</li>
          <li>{t('rights.erase')}</li>
          <li>{t('rights.restrict')}</li>
          <li>{t('rights.portability')}</li>
          <li>{t('rights.complaint')}</li>
        </ul>
      </div>
      <DeleteAccountDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen} email={email} />
    </SettingsCard>
  );
}

function SettingsCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <CardTitle>{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pt-0">{children}</CardContent>
    </Card>
  );
}

function PreferenceRow({
  label,
  description,
  switchLabel,
  ...switchProps
}: {
  label: string;
  description: string;
  switchLabel: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-t pt-4 first:border-t-0 first:pt-0">
      <div className="space-y-1">
        <Label>{label}</Label>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <Switch aria-label={switchLabel} {...switchProps} />
    </div>
  );
}
