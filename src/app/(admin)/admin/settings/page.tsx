'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { AdminError, AdminLoading, AdminPageHeader } from '@/components/admin/admin-ui';
import { AdminField, AdminFormError, focusFirstInvalid } from '@/components/admin/form-field';
import { UnsavedChangesDialog } from '@/components/admin/unsaved-changes-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useStoreSettings, useUpdateStoreSettings } from '@/entities/admin/hooks';
import type { StoreSettings } from '@/entities/admin/types';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { isFormDirty, useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';
import { useToast } from '@/shared/ui/toast';

/**
 * The settings the API uses (they head the invoice). Currency and shipping origin used to be here
 * too, but the server reads neither: orders are in rupiah and the origin is server configuration.
 */
const FIELDS = ['storeName', 'contactEmail', 'contactPhone', 'description'] as const;
type FormState = Record<(typeof FIELDS)[number], string>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toForm(settings: StoreSettings): FormState {
  const text = (key: (typeof FIELDS)[number]) =>
    typeof settings[key] === 'string' ? (settings[key] as string) : '';
  return {
    storeName: text('storeName'),
    contactEmail: text('contactEmail'),
    contactPhone: text('contactPhone'),
    description: text('description'),
  };
}

export default function SettingsPage() {
  const t = useTranslations('admin.settings');
  const query = useStoreSettings();
  const canWrite = useAdminAccess().can('settings:write');
  const settings = query.data ?? {};
  const onboarding = settings.onboarding as { completed?: boolean } | undefined;

  return (
    <div className="space-y-6">
      <AdminPageHeader title={t('title')} description={t('description')} />
      {!query.isFetchedAfterMount ? (
        <AdminLoading label={t('loading')} />
      ) : query.error && !query.data ? (
        <AdminError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          {canWrite ? null : (
            <p
              className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground"
              role="note"
            >
              {t('readOnly')}
            </p>
          )}
          <SettingsForm initialForm={toForm(settings)} canWrite={canWrite} />
          {canWrite && !onboarding?.completed ? <OnboardingCard /> : null}
        </>
      )}
    </div>
  );
}

function SettingsForm({ initialForm, canWrite }: { initialForm: FormState; canWrite: boolean }) {
  const t = useTranslations('admin.settings');
  const update = useUpdateStoreSettings();
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();
  const [form, setForm] = useState<FormState>(initialForm);
  /** Last saved values; the unsaved-changes guard compares against them. */
  const [baseline, setBaseline] = useState<FormState>(initialForm);
  const [emailInvalid, setEmailInvalid] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const guard = useUnsavedChangesGuard(isFormDirty(form, baseline));

  const set = (key: keyof FormState, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (update.isPending) return;
    setFormError(null);
    const email = form.contactEmail.trim();
    if (email && !EMAIL_PATTERN.test(email)) {
      setEmailInvalid(true);
      focusFirstInvalid(formRef.current);
      return;
    }
    const next: FormState = {
      storeName: form.storeName.trim(),
      contactEmail: email,
      contactPhone: form.contactPhone.trim(),
      description: form.description.trim(),
    };
    try {
      // Only what changed, so a colleague's change of another field stays.
      const changes = Object.fromEntries(
        Object.entries(next).filter(([key, value]) => value !== baseline[key as keyof FormState]),
      );
      if (Object.keys(changes).length > 0) await update.mutateAsync(changes);
      setForm(next);
      setBaseline(next);
      toast({ title: t('toast.saved'), variant: 'success' });
    } catch (error) {
      setFormError(adminErrorMessage(error, t('toast.saveFailed')));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">{t('profile')}</CardTitle>
        <CardDescription>{t('profileHint')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form ref={formRef} onSubmit={save} noValidate className="grid gap-5 md:grid-cols-2">
          <div className="empty:hidden md:col-span-2">
            <AdminFormError message={formError} />
          </div>
          <AdminField id="storeName" label={t('storeName')} className="md:col-span-2">
            {(control) => (
              <Input
                {...control}
                value={form.storeName}
                readOnly={!canWrite || update.isPending}
                onChange={(event) => set('storeName', event.target.value)}
              />
            )}
          </AdminField>
          <AdminField
            id="contactEmail"
            label={t('contactEmail')}
            error={emailInvalid ? t('emailInvalid') : null}
          >
            {(control) => (
              <Input
                {...control}
                type="email"
                value={form.contactEmail}
                readOnly={!canWrite || update.isPending}
                onChange={(event) => {
                  setEmailInvalid(false);
                  set('contactEmail', event.target.value);
                }}
              />
            )}
          </AdminField>
          <AdminField id="contactPhone" label={t('contactPhone')}>
            {(control) => (
              <Input
                {...control}
                type="tel"
                value={form.contactPhone}
                readOnly={!canWrite || update.isPending}
                onChange={(event) => set('contactPhone', event.target.value)}
              />
            )}
          </AdminField>
          <AdminField id="description" label={t('storeDescription')} className="md:col-span-2">
            {(control) => (
              <Textarea
                {...control}
                value={form.description}
                readOnly={!canWrite || update.isPending}
                onChange={(event) => set('description', event.target.value)}
              />
            )}
          </AdminField>
          {canWrite ? (
            <div>
              <Button type="submit" disabled={update.isPending}>
                {update.isPending ? t('saving') : t('save')}
              </Button>
            </div>
          ) : null}
        </form>
      </CardContent>
      <UnsavedChangesDialog guard={guard} />
    </Card>
  );
}

function OnboardingCard() {
  const t = useTranslations('admin.settings');
  const update = useUpdateStoreSettings();
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();

  const complete = async () => {
    try {
      await update.mutateAsync({ onboarding: { completed: true } });
      toast({ title: t('toast.onboardingComplete'), variant: 'success' });
    } catch (error) {
      toast({
        title: t('toast.saveFailed'),
        description: adminErrorMessage(error, t('toast.saveFailed')),
        variant: 'destructive',
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">{t('onboarding')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">{t('onboardingHint')}</p>
        <Button variant="outline" disabled={update.isPending} onClick={() => void complete()}>
          {t('markComplete')}
        </Button>
      </CardContent>
    </Card>
  );
}
