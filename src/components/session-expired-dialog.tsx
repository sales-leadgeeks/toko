'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useErrorMessage } from '@/shared/lib/error-messages';

interface SessionExpiredDialogProps {
  email: string;
  onSignIn: (password: string) => Promise<void>;
  onSignOut: () => void;
}

/**
 * Asks for the password again on top of the current page. The page stays mounted underneath, so a
 * half-filled form survives an expired session.
 */
export function SessionExpiredDialog({ email, onSignIn, onSignOut }: SessionExpiredDialogProps) {
  const t = useTranslations('auth.sessionExpired');
  const tFields = useTranslations('auth.fields');
  const errorMessage = useErrorMessage();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    // The dialog is portalled out of any form on the page, but React events still bubble to it.
    event.stopPropagation();
    setIsSubmitting(true);
    setError(null);
    try {
      await onSignIn(password);
    } catch (signInError) {
      setError(errorMessage(signInError));
      setIsSubmitting(false);
    }
  };

  const keepOpen = (event: Event) => event.preventDefault();

  return (
    <DialogPrimitive.Root open>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm" />
        <DialogPrimitive.Content
          className="fixed inset-x-4 top-1/2 z-[60] mx-auto max-w-md -translate-y-1/2 space-y-4 rounded-lg border bg-background p-6 shadow-lg"
          onEscapeKeyDown={keepOpen}
          onPointerDownOutside={keepOpen}
          onInteractOutside={keepOpen}
        >
          <div className="space-y-1.5">
            <DialogPrimitive.Title className="text-lg font-semibold">
              {t('title')}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="text-sm text-muted-foreground">
              {t('description')}
            </DialogPrimitive.Description>
          </div>
          <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)}>
            <div className="space-y-2">
              <Label htmlFor="session-email">{tFields('email')}</Label>
              <Input
                id="session-email"
                type="email"
                name="email"
                autoComplete="username"
                value={email}
                readOnly
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="session-password">{tFields('password')}</Label>
              <Input
                id="session-password"
                type="password"
                name="password"
                autoComplete="current-password"
                autoFocus
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'session-error' : undefined}
              />
              {error ? (
                <p id="session-error" role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={onSignOut}>
                {t('signOut')}
              </Button>
              <Button type="submit" disabled={isSubmitting || !password}>
                {isSubmitting ? t('submitting') : t('submit')}
              </Button>
            </div>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
