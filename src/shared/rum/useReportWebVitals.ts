'use client';

import { useEffect } from 'react';

import { reportWebVital, resolveDestinations } from './transport';
import { subscribeToWebVitals } from './vitals';

import { consentStatus, subscribeToConsent } from '@/shared/consent/store';
import { initPosthog } from '@/shared/telemetry/posthog';
import { initSentry } from '@/shared/telemetry/sentry';

const GLOBAL_FLAG = '__TOKO_RUM_INITIALISED__';

declare global {
  interface Window {
    __TOKO_RUM_INITIALISED__?: boolean;
  }
}

/**
 * Starts monitoring and measuring once the visitor allows it. In development the measuring starts
 * right away, for the local overlay; nothing is sent.
 */
export const useReportWebVitals = () => {
  useEffect(() => {
    if (window[GLOBAL_FLAG]) {
      return undefined;
    }
    window[GLOBAL_FLAG] = true;

    initSentry();
    initPosthog();

    const isDevelopment = process.env.NODE_ENV === 'development';
    let stop: (() => void) | undefined;
    const sync = () => {
      const isWanted =
        isDevelopment ||
        (consentStatus('analytics') === 'granted' && resolveDestinations().size > 0);
      if (isWanted) {
        stop ??= subscribeToWebVitals(reportWebVital);
      } else {
        stop?.();
        stop = undefined;
      }
    };
    const unsubscribe = subscribeToConsent(sync);
    sync();

    return () => {
      unsubscribe();
      stop?.();
      window[GLOBAL_FLAG] = false;
    };
  }, []);
};
