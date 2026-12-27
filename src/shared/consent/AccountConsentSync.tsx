'use client';

import { useEffect } from 'react';

import { setAccountConsent } from './store';

import { useAuth } from '@/components/providers/AuthProvider';
import { privacyApi } from '@/lib/api/services/privacy';

/**
 * Reads the signed-in user's privacy preferences into the consent store. If they cannot be read,
 * the answer stays unknown and nothing optional runs.
 */
export function AccountConsentSync() {
  const { user, isLoading } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) {
      setAccountConsent(isLoading ? undefined : null);
      return;
    }
    let current = true;
    setAccountConsent(undefined);
    privacyApi
      .getPreferences()
      .then((preferences) => {
        if (!current) return;
        setAccountConsent({
          analytics: preferences.analyticsTracking,
          personalization: preferences.dataProcessing,
        });
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [userId, isLoading]);

  return null;
}
