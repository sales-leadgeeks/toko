'use client';

import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, MailWarning } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';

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
import { Input } from '@/components/ui/input';
import { authApi } from '@/lib/api/services';
import { isValidPhoneNumber } from '@/lib/api/utils';
import { cn } from '@/lib/utils';
import { useFormat } from '@/shared/i18n/use-format';
import { describeUserAgent } from '@/shared/lib/deviceName';
import { errorMessage } from '@/shared/lib/error-messages';
import { fieldA11y } from '@/shared/ui/forms/accessibility';
import { BaseSkeleton } from '@/shared/ui/skeletons/BaseSkeleton';
import { useToast } from '@/shared/ui/toast';

interface ProfileForm {
  name: string;
  phone?: string;
}

export default function ProfilePage() {
  const t = useTranslations('account.profile');
  const tAccount = useTranslations('account');
  const tErrors = useTranslations('errors');
  const fmt = useFormat();
  const { user, isAuthenticated, isLoading, updateProfile, logoutAll } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resendSuccess, setResendSuccess] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [isLoggingOutAll, setIsLoggingOutAll] = useState(false);
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
  const form = useForm<ProfileForm>({
    defaultValues: {
      name: '',
      phone: '',
    },
    mode: 'onChange',
    reValidateMode: 'onChange',
  });

  const savedName = user?.name ?? '';
  const savedPhone = user?.phone ?? '';
  useEffect(() => {
    form.reset({ name: savedName, phone: savedPhone });
    // Not `user` itself: it is a new object after every refresh, also while somebody is typing.
  }, [form, savedName, savedPhone]);

  const onSubmit = async (values: ProfileForm) => {
    setIsSubmitting(true);
    setResendSuccess(null);
    setResendError(null);
    try {
      await updateProfile({
        name: values.name.trim(),
        // An empty string clears the saved number.
        phone: values.phone?.trim() ?? '',
      });
      toast({ variant: 'success', description: t('updated') });
    } catch (error) {
      const message = errorMessage(error, tErrors);
      form.setError('root', { message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user?.email) {
      return;
    }
    setIsSubmitting(true);
    setResendSuccess(null);
    setResendError(null);
    try {
      await authApi.resendVerification({ email: user.email });
      setResendSuccess(t('verificationSent'));
    } catch (error) {
      setResendError(errorMessage(error, tErrors));
    } finally {
      setIsSubmitting(false);
    }
  };

  const sessionsQuery = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: () => authApi.getSessions(),
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
  });

  const sortedSessions = useMemo(() => {
    const sessions = sessionsQuery.data ?? [];
    return [...sessions].sort((a, b) => {
      if (a.current) return -1;
      if (b.current) return 1;
      return new Date(b.lastActive).getTime() - new Date(a.lastActive).getTime();
    });
  }, [sessionsQuery.data]);

  // `POST /auth/logout/all` revokes every session including this one (204, refresh
  // cookie cleared), so the user is signed out here too and sent to the login page.
  const handleLogoutAllSessions = async () => {
    setIsLoggingOutAll(true);
    setSecurityError(null);
    try {
      await logoutAll();
      setConfirmLogoutAll(false);
      toast({ variant: 'success', description: t('security.loggedOutAll') });
      router.replace('/login');
    } catch (error) {
      setConfirmLogoutAll(false);
      setSecurityError(errorMessage(error, tErrors));
    } finally {
      setIsLoggingOutAll(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <BaseSkeleton className="h-7 w-40" />
          <BaseSkeleton className="mt-2 h-4 w-56" />
        </div>
        <div className="space-y-4 rounded-lg border p-6">
          <BaseSkeleton className="h-10 w-full" />
          <BaseSkeleton className="h-10 w-full" />
          <BaseSkeleton className="h-10 w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <SignInRequired title={t('title')} description={t('guestDescription')} />;
  }

  const deviceLabel = (userAgent: string | undefined) => {
    const { browser, system } = describeUserAgent(userAgent ?? '');
    if (browser && system) return t('security.device', { browser, system });
    // Apps and tools name themselves briefly; a long unrecognized agent string helps nobody.
    const isReadable = !!userAgent && userAgent.length <= 40;
    return browser ?? system ?? (isReadable ? userAgent : t('security.unknownDevice'));
  };

  const nameError = form.formState.errors.name?.message;
  const nameErrorId = nameError ? 'profile-name-error' : undefined;
  const phoneError = form.formState.errors.phone?.message;
  const phoneErrorId = phoneError ? 'profile-phone-error' : undefined;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Breadcrumbs
        items={[
          { label: tAccount('breadcrumb.home'), href: '/' },
          { label: tAccount('breadcrumb.account'), href: '/account' },
          { label: t('title') },
        ]}
      />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('description')}</p>
        </div>
      </div>

      <div
        className={cn(
          'space-y-3 rounded-lg border p-4 text-sm',
          user.emailVerified
            ? 'border-border bg-card'
            : 'border-warning-line bg-warning-soft text-warning',
        )}
      >
        <div className="flex items-start gap-3">
          {user.emailVerified ? (
            <CheckCircle2 className="h-5 w-5 text-success" aria-hidden="true" />
          ) : (
            <MailWarning className="h-5 w-5 text-warning" aria-hidden="true" />
          )}
          <div className="space-y-1">
            <p className="font-medium">
              {user.emailVerified ? t('emailVerified') : t('emailUnverified')}
            </p>
            <p>{user.emailVerified ? t('verifiedDescription') : t('unverifiedDescription')}</p>
          </div>
        </div>
        {!user.emailVerified ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={handleResendVerification} disabled={isSubmitting}>
              {t('resendVerification')}
            </Button>
            <Link href="/verify-email" className="text-sm font-medium underline">
              {t('openVerification')}
            </Link>
          </div>
        ) : null}
        {resendSuccess ? (
          <p className="text-sm text-success" role="status" aria-live="polite">
            {resendSuccess}
          </p>
        ) : null}
        {resendError ? (
          <p className="text-sm text-destructive" role="alert">
            {resendError}
          </p>
        ) : null}
      </div>

      <form
        className="space-y-4 rounded-lg border p-6"
        onSubmit={form.handleSubmit(onSubmit)}
        aria-busy={isSubmitting ? 'true' : undefined}
      >
        {form.formState.errors.root?.message ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {form.formState.errors.root.message}
          </div>
        ) : null}
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="name">
            {t('fields.name')}
          </label>
          <Input
            {...form.register('name', { required: t('validation.nameRequired') })}
            {...fieldA11y('name', nameErrorId)}
            autoComplete="name"
            required
            disabled={isSubmitting}
          />
          {nameError ? (
            <p className="text-xs text-destructive" id={nameErrorId} role="alert">
              {nameError}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="email">
            {t('fields.email')}
          </label>
          <Input id="email" value={user.email} disabled readOnly />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="phone">
            {t('fields.phone')}
          </label>
          <Input
            {...form.register('phone', {
              validate: (value) =>
                !value || isValidPhoneNumber(value) || t('validation.phoneInvalid'),
            })}
            {...fieldA11y('phone', phoneErrorId)}
            autoComplete="tel"
            placeholder={t('fields.phonePlaceholder')}
            disabled={isSubmitting}
          />
          {phoneError ? (
            <p className="text-xs text-destructive" id={phoneErrorId} role="alert">
              {phoneError}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button asChild variant="ghost" size="sm">
            <Link href="/forgot-password">{t('changePassword')}</Link>
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? t('saving') : t('save')}
          </Button>
        </div>
      </form>

      <section className="space-y-4 rounded-lg border p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{t('security.title')}</h2>
            <p className="text-sm text-muted-foreground">{t('security.description')}</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfirmLogoutAll(true)}
            disabled={isLoggingOutAll}
          >
            {isLoggingOutAll ? t('security.processing') : t('security.logoutAll')}
          </Button>
        </div>

        {securityError ? (
          <div
            className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            role="alert"
          >
            {securityError}
          </div>
        ) : null}

        {sessionsQuery.isLoading ? (
          <div className="space-y-3">
            <BaseSkeleton className="h-4 w-1/3" />
            <BaseSkeleton className="h-10 w-full" />
            <BaseSkeleton className="h-10 w-full" />
          </div>
        ) : sessionsQuery.error && !sessionsQuery.data ? (
          <div
            className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            role="alert"
          >
            {t('security.loadFailed')}
          </div>
        ) : sortedSessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('security.empty')}</p>
        ) : (
          <ul className="space-y-3">
            {sortedSessions.map((session) => (
              <li key={session.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-medium text-foreground">
                      {deviceLabel(session.device)}
                      {session.current ? (
                        <span className="ml-2 rounded-full bg-success-soft px-2 py-0.5 text-xs font-medium text-success">
                          {t('security.thisDevice')}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t('security.ip', { ip: session.ipAddress })}
                      {session.location ? ` • ${session.location}` : ''}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t('security.signedIn', { date: fmt.dateTime(session.lastActive) })}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {sortedSessions.length > 0 ? (
          <p className="text-xs text-muted-foreground">{t('security.expiredHint')}</p>
        ) : null}
      </section>

      <Dialog
        open={confirmLogoutAll}
        onOpenChange={(open) => !isLoggingOutAll && setConfirmLogoutAll(open)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('security.confirmTitle')}</DialogTitle>
            <DialogDescription>{t('security.confirmDescription')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmLogoutAll(false)}
              disabled={isLoggingOutAll}
            >
              {t('security.cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleLogoutAllSessions()}
              disabled={isLoggingOutAll}
            >
              {isLoggingOutAll ? t('security.processing') : t('security.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
