'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, MailCheck, MailWarning } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import { useAuth } from '@/components/providers/AuthProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthErrorMessage } from '@/entities/auth/hooks';
import type { ResendVerificationInput } from '@/entities/auth/schemas';
import { resendVerificationInputSchema } from '@/entities/auth/schemas';
import { authApi } from '@/lib/api/services';
import { errorMessage } from '@/shared/lib/error-messages';
import { fieldA11y } from '@/shared/ui/forms/accessibility';

type VerificationStatus = 'idle' | 'verifying' | 'success' | 'error';

function VerifyEmailContent() {
  const { user, isAuthenticated, refreshUser } = useAuth();
  const t = useTranslations('auth.verify');
  const tf = useTranslations('auth.fields');
  const tErrors = useTranslations('errors');
  const errorText = useAuthErrorMessage();
  const searchParams = useSearchParams();
  const token = useMemo(() => searchParams.get('token') ?? '', [searchParams]);
  const emailParam = useMemo(() => searchParams.get('email') ?? '', [searchParams]);
  const [status, setStatus] = useState<VerificationStatus>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  // A token works once, so it must never be sent a second time.
  const sentToken = useRef<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  const { register, handleSubmit, formState, setError, reset } = useForm<ResendVerificationInput>({
    resolver: zodResolver(resendVerificationInputSchema),
    defaultValues: {
      email: emailParam || user?.email || '',
    },
    mode: 'onChange',
    reValidateMode: 'onChange',
  });

  useEffect(() => {
    reset({ email: emailParam || user?.email || '' });
  }, [emailParam, reset, user?.email]);

  useEffect(() => {
    if (!token || sentToken.current === token) return;
    sentToken.current = token;
    setStatus('verifying');
    authApi
      .verifyEmail({ token })
      .then(() => setStatus('success'))
      .catch((error: unknown) => {
        setStatus('error');
        setStatusMessage(errorMessage(error, tErrors));
      });
  }, [token, tErrors]);

  // The session may still be loading when the answer arrives, so this waits for both.
  const isVerified = status === 'success';
  const refreshUserRef = useRef(refreshUser);
  useEffect(() => {
    refreshUserRef.current = refreshUser;
  });
  useEffect(() => {
    if (isVerified && isAuthenticated) void refreshUserRef.current();
  }, [isVerified, isAuthenticated]);

  const onResend = async (values: ResendVerificationInput) => {
    setIsResending(true);
    try {
      await authApi.resendVerification(values);
      setResendMessage(t('resendSuccess'));
    } catch (error) {
      setError('root', { message: errorMessage(error, tErrors) });
    } finally {
      setIsResending(false);
    }
  };

  const emailError = errorText(formState.errors.email?.message);
  const emailErrorId = emailError ? 'verify-email-error' : undefined;

  if (status === 'verifying') {
    return (
      <div
        className="mx-auto w-full max-w-md space-y-6 text-center"
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center justify-center">
          <div className="rounded-full bg-muted p-4 text-muted-foreground">
            <MailCheck className="h-7 w-7" aria-hidden="true" />
          </div>
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">{t('verifyingTitle')}</h1>
          <p className="text-sm text-muted-foreground">{t('verifyingDescription')}</p>
        </div>
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div
        className="mx-auto w-full max-w-md space-y-6 text-center"
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center justify-center">
          <div className="rounded-full bg-success-soft p-4 text-success">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </div>
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">{t('successTitle')}</h1>
          <p className="text-sm text-muted-foreground">{statusMessage ?? t('verified')}</p>
        </div>
        <Button asChild className="w-full">
          <Link href={isAuthenticated ? '/account' : '/login'}>
            {isAuthenticated ? t('goToAccount') : t('backToLogin')}
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('description')}</p>
      </div>
      <div className="space-y-3">
        {/* Without a link there is nothing that could be invalid: they came to ask for one. */}
        {token || statusMessage ? (
          <div className="rounded-lg border border-warning-line bg-warning-soft p-4 text-sm text-warning">
            <div className="flex items-start gap-3">
              <MailWarning className="mt-0.5 h-5 w-5 text-warning" aria-hidden="true" />
              <p>{statusMessage ?? t('invalidLink')}</p>
            </div>
          </div>
        ) : null}
        {resendMessage ? (
          <div
            className="rounded-lg border border-success-line bg-success-soft p-3 text-sm text-success"
            role="status"
            aria-live="polite"
          >
            {resendMessage}
          </div>
        ) : null}
      </div>
      <form className="space-y-4" onSubmit={handleSubmit(onResend)} aria-busy={isResending}>
        {formState.errors.root?.message ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {formState.errors.root.message}
          </div>
        ) : null}
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="email">
            {tf('email')}
          </label>
          <Input
            {...register('email')}
            {...fieldA11y('email', emailErrorId)}
            type="email"
            autoComplete="email"
            required
          />
          {emailError ? (
            <p className="text-xs text-destructive" id={emailErrorId} role="alert">
              {emailError}
            </p>
          ) : null}
        </div>
        <Button className="w-full" disabled={isResending} type="submit">
          {isResending ? t('submitting') : t('submit')}
        </Button>
        <Button asChild variant="outline" className="w-full">
          <Link href="/login">{t('backToLogin')}</Link>
        </Button>
      </form>
    </div>
  );
}

export default function VerifyEmailPage() {
  const t = useTranslations('common');
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-md space-y-6 text-center">
          <h1 className="text-2xl font-bold">{t('loading')}</h1>
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
