'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { AdminField, AdminFormError, focusFirstInvalid } from '@/components/admin/form-field';
import { UnsavedChangesDialog } from '@/components/admin/unsaved-changes-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useCreateAdminWebhook, useUpdateAdminWebhook } from '@/entities/admin/hooks';
import type { AdminWebhookEndpoint } from '@/entities/admin/types';
import {
  EMPTY_WEBHOOK_FORM,
  WEBHOOK_TOPICS,
  endpointToForm,
  validateWebhookForm,
  webhookFormToInput,
  type WebhookForm,
  type WebhookFormErrors,
} from '@/entities/admin/webhook-form';
import { isFormDirty, useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';
import { useToast } from '@/shared/ui/toast';

/** Readable name of a topic; one the web app does not know yet is shown as it is. */
export function useTopicLabel() {
  const t = useTranslations('admin.webhooks.topics');
  return (topic: string): string => {
    const key = topic.replace(/\./g, '_');
    return t.has(key as never) ? t(key as never) : topic;
  };
}

/** Create (`endpoint: null`) or edit an endpoint. Mount it only while open. */
export function WebhookDialog({
  endpoint,
  onClose,
}: {
  endpoint: AdminWebhookEndpoint | null;
  onClose: () => void;
}) {
  const t = useTranslations('admin.webhooks');
  const tCommon = useTranslations('admin.common');
  const topicLabel = useTopicLabel();
  const adminErrorMessage = useAdminErrorMessage();
  const { toast } = useToast();
  const createWebhook = useCreateAdminWebhook();
  const updateWebhook = useUpdateAdminWebhook();
  const saving = createWebhook.isPending || updateWebhook.isPending;
  const [baseline] = useState<WebhookForm>(() =>
    endpoint ? endpointToForm(endpoint) : EMPTY_WEBHOOK_FORM,
  );
  const [form, setForm] = useState<WebhookForm>(baseline);
  const [errors, setErrors] = useState<WebhookFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [secretVisible, setSecretVisible] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const guard = useUnsavedChangesGuard(isFormDirty(form, baseline));
  // Keep topics set elsewhere, so editing the name does not drop them.
  const topics = [
    ...WEBHOOK_TOPICS,
    ...baseline.topics.filter((topic) => !(WEBHOOK_TOPICS as readonly string[]).includes(topic)),
  ];

  const set = <K extends keyof WebhookForm>(field: K, value: WebhookForm[K]) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };
  const errorOf = (field: keyof WebhookFormErrors) => {
    const key = errors[field];
    return key ? t(`errors.${key}`) : null;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);
    const found = validateWebhookForm(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }
    const input = webhookFormToInput(form);
    try {
      if (endpoint) await updateWebhook.mutateAsync({ id: endpoint.id, data: input });
      else await createWebhook.mutateAsync(input);
      toast({
        title: endpoint ? t('toast.updated') : t('toast.created'),
        description: input.name,
        variant: 'success',
      });
      onClose();
    } catch (error) {
      setFormError(adminErrorMessage(error, t('toast.saveFailed')));
    }
  };

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && !saving && guard.confirmNavigation(onClose)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{endpoint ? t('edit') : t('add')}</DialogTitle>
            <DialogDescription>{t('form.description')}</DialogDescription>
          </DialogHeader>
          <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
            <AdminFormError message={formError} />
            <AdminField id="webhook-name" label={t('form.name')} error={errorOf('name')}>
              {(control) => (
                <Input
                  {...control}
                  value={form.name}
                  onChange={(event) => set('name', event.target.value)}
                  placeholder={t('form.namePlaceholder')}
                />
              )}
            </AdminField>
            <AdminField id="webhook-url" label={t('form.url')} error={errorOf('url')}>
              {(control) => (
                <Input
                  {...control}
                  type="url"
                  value={form.url}
                  onChange={(event) => set('url', event.target.value)}
                  placeholder="https://example.com/hooks/toko"
                />
              )}
            </AdminField>
            <AdminField
              id="webhook-secret"
              label={t('form.secret')}
              hint={t('form.secretHint')}
              error={errorOf('secret')}
            >
              {(control) => (
                <div className="flex gap-2">
                  <Input
                    {...control}
                    type={secretVisible ? 'text' : 'password'}
                    autoComplete="off"
                    value={form.secret}
                    onChange={(event) => set('secret', event.target.value)}
                    placeholder={t('form.secretPlaceholder')}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    aria-pressed={secretVisible}
                    onClick={() => setSecretVisible((visible) => !visible)}
                  >
                    {secretVisible ? t('form.hideSecret') : t('form.showSecret')}
                  </Button>
                </div>
              )}
            </AdminField>
            <fieldset
              className="space-y-2"
              aria-describedby={errors.topics ? 'webhook-topics-error' : undefined}
            >
              <legend className="text-sm font-medium">{t('form.topics')}</legend>
              {errors.topics ? (
                <p id="webhook-topics-error" className="text-sm text-destructive">
                  {errorOf('topics')}
                </p>
              ) : null}
              <div className="grid gap-2 sm:grid-cols-2">
                {topics.map((topic) => (
                  <div key={topic} className="flex items-center gap-2">
                    <Checkbox
                      id={`topic-${topic}`}
                      checked={form.topics.includes(topic)}
                      aria-invalid={errors.topics ? true : undefined}
                      onCheckedChange={(checked) =>
                        set(
                          'topics',
                          checked === true
                            ? [...form.topics, topic]
                            : form.topics.filter((item) => item !== topic),
                        )
                      }
                    />
                    <Label htmlFor={`topic-${topic}`} className="font-normal" title={topic}>
                      {topicLabel(topic)}
                    </Label>
                  </div>
                ))}
              </div>
            </fieldset>
            <div className="flex items-center gap-3">
              <Switch
                id="webhook-active"
                aria-label={t('form.active')}
                checked={form.active}
                onCheckedChange={(checked) => set('active', checked)}
              />
              <Label htmlFor="webhook-active">{t('form.active')}</Label>
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => guard.confirmNavigation(onClose)}
              >
                {tCommon('cancel')}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? tCommon('saving') : endpoint ? t('form.update') : t('form.create')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <UnsavedChangesDialog guard={guard} />
    </>
  );
}
