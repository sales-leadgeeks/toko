'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';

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
import { Label } from '@/components/ui/label';
import { useDeleteAccount } from '@/entities/privacy/hooks';
import { releasePushSubscription } from '@/entities/web-push/release';
import { endSession } from '@/lib/api/session';
import { useErrorMessage } from '@/shared/lib/error-messages';
import { useToast } from '@/shared/ui/toast';

interface DeleteAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
}

/** Deletes the account for good; the user confirms by typing their email address. */
export function DeleteAccountDialog({ open, onOpenChange, email }: DeleteAccountDialogProps) {
  const deleteAccount = useDeleteAccount();
  return (
    <Dialog open={open} onOpenChange={(next) => !deleteAccount.isPending && onOpenChange(next)}>
      <DialogContent className="max-w-md">
        <ConfirmForm email={email} mutation={deleteAccount} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ConfirmForm({
  email,
  mutation,
  onCancel,
}: {
  email: string;
  mutation: ReturnType<typeof useDeleteAccount>;
  onCancel: () => void;
}) {
  const t = useTranslations('account.privacy');
  const router = useRouter();
  const { toast } = useToast();
  const errorMessage = useErrorMessage();
  const [typed, setTyped] = useState('');
  const isConfirmed = typed.trim().toLowerCase() === email.toLowerCase();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isConfirmed) return;
    mutation.mutate(undefined, {
      onSuccess: () => {
        toast({ variant: 'success', description: t('toast.deleted') });
        router.replace('/');
        // The API forgot this browser with the account; without this the next account looks subscribed.
        void releasePushSubscription({ localOnly: true });
        // Clears every cache and store of this browser, here and in other tabs.
        endSession('signed-out');
      },
    });
  };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>{t('deleteDialog.title')}</DialogTitle>
        <DialogDescription>{t('deleteDialog.description')}</DialogDescription>
      </DialogHeader>
      <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
        <li>{t('deleteDialog.removed')}</li>
        <li>{t('deleteDialog.orders')}</li>
        <li>{t('deleteDialog.export')}</li>
      </ul>
      <div className="space-y-2">
        <Label htmlFor="delete-confirm">{t('deleteDialog.typeEmail', { email })}</Label>
        <Input
          id="delete-confirm"
          type="email"
          autoComplete="off"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      </div>
      {mutation.error ? (
        <p role="alert" className="text-sm text-destructive">
          {t('toast.deleteFailed')} {errorMessage(mutation.error)}
        </p>
      ) : null}
      <DialogFooter className="gap-2 sm:space-x-0">
        <Button type="button" variant="outline" onClick={onCancel} disabled={mutation.isPending}>
          {t('deleteDialog.cancel')}
        </Button>
        <Button type="submit" variant="destructive" disabled={!isConfirmed || mutation.isPending}>
          {mutation.isPending ? t('deleteDialog.deleting') : t('deleteDialog.confirm')}
        </Button>
      </DialogFooter>
    </form>
  );
}
