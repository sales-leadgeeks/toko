'use client';

import { Cookie } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  registerConsentDialog,
  saveConsentChoices,
  useConsentState,
  type ConsentCategory,
  type ConsentChoices,
} from '@/shared/consent/store';

const CATEGORIES: ConsentCategory[] = ['analytics', 'personalization'];

const ALL: ConsentChoices = { analytics: true, personalization: true };
const NONE: ConsentChoices = { analytics: false, personalization: false };

/** Asks once per browser, and lets the visitor change the answer at any time. */
export function CookieConsentBanner() {
  const t = useTranslations('common.cookieConsent');
  const { decided, choices } = useConsentState();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    registerConsentDialog(() => setIsOpen(true));
    return () => registerConsentDialog(null);
  }, []);

  const save = (next: ConsentChoices) => {
    saveConsentChoices(next);
    setIsOpen(false);
  };

  return (
    <>
      {decided ? (
        <Button
          variant="ghost"
          size="icon"
          className="fixed bottom-20 right-4 z-40 rounded-full bg-primary/90 text-primary-foreground shadow-lg hover:bg-primary md:bottom-4"
          onClick={() => setIsOpen(true)}
          aria-label={t('openPreferences')}
        >
          <Cookie className="h-5 w-5" aria-hidden="true" />
        </Button>
      ) : null}
      {decided === false ? (
        <div
          role="dialog"
          aria-label={t('bannerTitle')}
          className="fixed bottom-20 left-4 right-4 z-40 mx-auto max-w-lg rounded-xl border bg-background/95 p-4 shadow-xl backdrop-blur-md sm:left-auto sm:right-6 md:bottom-4"
        >
          <div className="flex items-start gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10">
              <Cookie className="h-5 w-5 text-primary" aria-hidden="true" />
            </div>
            <div className="flex-1 text-sm">
              <h2 className="font-semibold text-foreground">{t('bannerTitle')}</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('bannerDescription')}{' '}
                <Link href="/privacy" className="underline hover:text-foreground">
                  {t('privacyPolicy')}
                </Link>
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {/* Refusing is as easy, and as visible, as accepting. */}
                <Button size="sm" onClick={() => save(ALL)}>
                  {t('acceptAll')}
                </Button>
                <Button size="sm" onClick={() => save(NONE)}>
                  {t('rejectAll')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setIsOpen(true)}>
                  {t('customize')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-md sm:max-w-lg">
          {/* Mounted per opening, so a cancelled change does not linger. */}
          <ConsentForm initial={choices} onSave={save} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function ConsentForm({
  initial,
  onSave,
}: {
  initial: ConsentChoices;
  onSave: (choices: ConsentChoices) => void;
}) {
  const t = useTranslations('common.cookieConsent');
  const { account } = useConsentState();
  const [draft, setDraft] = useState(initial);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('dialogTitle')}</DialogTitle>
        <DialogDescription>{t('dialogDescription')}</DialogDescription>
      </DialogHeader>

      <div className="max-h-[50vh] space-y-3 overflow-y-auto">
        <ConsentRow
          label={t('necessary.label')}
          description={t('necessary.description')}
          checked
          disabled
        />
        {CATEGORIES.map((category) => (
          <ConsentRow
            key={category}
            label={t(`${category}.label`)}
            description={t(`${category}.description`)}
            checked={draft[category]}
            onCheckedChange={(checked) => setDraft({ ...draft, [category]: checked })}
            note={
              account && !account[category]
                ? t.rich('accountRefuses', {
                    link: (chunks) => (
                      <Link href="/account/privacy" className="underline">
                        {chunks}
                      </Link>
                    ),
                  })
                : undefined
            }
          />
        ))}
      </div>

      <DialogFooter className="gap-2 sm:space-x-0">
        <Button variant="outline" onClick={() => onSave(NONE)}>
          {t('rejectAll')}
        </Button>
        <Button variant="outline" onClick={() => onSave(ALL)}>
          {t('acceptAll')}
        </Button>
        <Button onClick={() => onSave(draft)}>{t('savePreferences')}</Button>
      </DialogFooter>

      <p className="text-xs text-muted-foreground">
        {t('footnote')}{' '}
        <Link href="/privacy" className="underline hover:text-foreground">
          {t('privacyPolicy')}
        </Link>
      </p>
    </>
  );
}

function ConsentRow({
  label,
  description,
  note,
  ...switchProps
}: {
  label: string;
  description: string;
  note?: React.ReactNode;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        <p id={`${id}-description`} className="text-xs text-muted-foreground">
          {description}
        </p>
        {note ? <p className="text-xs font-medium text-foreground">{note}</p> : null}
      </div>
      <Switch id={id} aria-describedby={`${id}-description`} {...switchProps} />
    </div>
  );
}
