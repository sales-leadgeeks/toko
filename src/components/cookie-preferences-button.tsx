'use client';

import { useTranslations } from 'next-intl';

import { openConsentDialog } from '@/shared/consent/store';

/** Reopens the cookie choices from the footer, where it covers nothing. */
export function CookiePreferencesButton({ className }: { className?: string }) {
  const t = useTranslations('common.cookieConsent');
  return (
    <button type="button" onClick={openConsentDialog} className={className}>
      {t('openPreferences')}
    </button>
  );
}
