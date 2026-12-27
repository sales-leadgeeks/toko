'use client';

import { LogIn } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/** The current page (path + query) to come back to after signing in. */
function currentReturnPath(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname}${window.location.search}` || '/';
}

interface LoginPromptProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  icon?: ReactNode;
}

/** Shown to signed-out shoppers who try something that needs an account. */
export function LoginPrompt({ open, onOpenChange, title, icon }: LoginPromptProps) {
  const t = useTranslations('common.loginPrompt');
  const loginHref = `/login?redirect=${encodeURIComponent(currentReturnPath())}` as Route;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <span className="mb-2 grid h-11 w-11 place-items-center rounded-full bg-accent text-primary">
            {icon ?? <LogIn className="h-5 w-5" aria-hidden="true" />}
          </span>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t('cancel')}
          </Button>
          <Button asChild>
            <Link href={loginHref}>{t('signIn')}</Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
