import type { PostHog, PostHogConfig } from 'posthog-js';

import { createLazySdk } from './lazy-sdk';
import { recordTelemetryEvent } from './qa-channel';
import { scrubData, scrubText } from './scrub';

/** Only what we name is collected: no autocapture, recordings, surveys, flags or remote scripts. */
const CONFIG: Partial<PostHogConfig> = {
  api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com',
  autocapture: false,
  capture_pageview: false,
  capture_pageleave: false,
  capture_performance: false,
  capture_exceptions: false,
  disable_session_recording: true,
  disable_surveys: true,
  disable_external_dependency_loading: true,
  advanced_disable_flags: true,
  person_profiles: 'identified_only',
  persistence: 'localStorage+cookie',
  secure_cookie: true,
  respect_dnt: true,
  property_blacklist: ['$ip'],
  // PostHog adds the page and referrer URLs itself. Its own keys (`token`, `distinct_id`) must stay,
  // so only the values are scrubbed here; ours were already filtered by key.
  before_send: (event) => {
    if (!event) return event;
    for (const [key, value] of Object.entries(event.properties)) {
      if (typeof value === 'string' && key !== 'token') event.properties[key] = scrubText(value);
    }
    return event;
  },
};

const optIn = (posthog: PostHog) => posthog.opt_in_capturing({ captureEventName: false });

const sdk = createLazySdk<PostHog>({
  start: async () => {
    const { default: posthog } = await import('posthog-js');
    posthog.init(process.env.NEXT_PUBLIC_POSTHOG_KEY as string, CONFIG);
    // An earlier withdrawal is remembered in storage; this only runs with consent.
    if (posthog.has_opted_out_capturing()) optIn(posthog);
    return posthog;
  },
  stop: (posthog) => {
    posthog.opt_out_capturing();
    // Removes the visitor id from the cookie and localStorage as well.
    posthog.reset(true);
    posthog.set_config({ disable_persistence: true });
  },
  resume: (posthog) => {
    posthog.set_config({ disable_persistence: false });
    optIn(posthog);
  },
});

// Inlined at build time, so builds without a key drop the SDK chunk's trigger entirely.
const isEnabled = () =>
  Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY) && process.env.NODE_ENV !== 'test';

/** The running client, or null without a key, without consent, or while it loads. */
export const getPosthog = (): PostHog | null => (isEnabled() ? sdk.current() : null);

export const initPosthog = () => {
  if (isEnabled()) sdk.init();
};

export const capturePosthogEvent = (event: string, properties?: Record<string, unknown>) => {
  recordTelemetryEvent(event, properties);
  if (!isEnabled()) return;
  const safe = scrubData(properties);
  sdk.run((posthog) => posthog.capture(event, safe));
};
