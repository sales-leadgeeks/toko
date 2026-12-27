import type * as SentryBrowser from '@sentry/browser';

import { createLazySdk } from './lazy-sdk';
import { recordBreadcrumb } from './qa-channel';
import { scrubData, scrubText } from './scrub';

type Sentry = typeof SentryBrowser;
type SentryClient = Pick<Sentry, 'addBreadcrumb' | 'captureException' | 'captureMessage'>;

function scrubEvent(event: SentryBrowser.ErrorEvent): SentryBrowser.ErrorEvent {
  return {
    ...event,
    user: undefined,
    message: event.message && scrubText(event.message),
    request: event.request && { url: event.request.url && scrubText(event.request.url) },
    extra: scrubData(event.extra),
    contexts: event.contexts && {
      browser: event.contexts.browser,
      os: event.contexts.os,
      trace: event.contexts.trace,
    },
    breadcrumbs: event.breadcrumbs?.map(scrubBreadcrumb),
    exception: event.exception && {
      values: event.exception.values?.map((value) => ({
        ...value,
        value: value.value && scrubText(value.value),
        // An error without a script reports the page's address as its file.
        stacktrace: value.stacktrace && {
          ...value.stacktrace,
          frames: value.stacktrace.frames?.map((frame) => ({
            ...frame,
            filename: frame.filename && scrubText(frame.filename),
            abs_path: frame.abs_path && scrubText(frame.abs_path),
          })),
        },
      })),
    },
  };
}

function scrubBreadcrumb(breadcrumb: SentryBrowser.Breadcrumb): SentryBrowser.Breadcrumb {
  return {
    ...breadcrumb,
    message: breadcrumb.message && scrubText(breadcrumb.message),
    data: scrubData(breadcrumb.data),
  };
}

const sdk = createLazySdk<Sentry>({
  start: async () => {
    const sentry = await import('@sentry/browser');
    sentry.init({
      dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
      environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
      release: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
      sendDefaultPii: false,
      // Errors only. Sessions would send a request on every visit; traces record request URLs.
      integrations: (defaults) => defaults.filter(({ name }) => name !== 'BrowserSession'),
      beforeSend: scrubEvent,
      // Console output can hold anything.
      beforeBreadcrumb: (breadcrumb) =>
        breadcrumb.category === 'console' ? null : scrubBreadcrumb(breadcrumb),
    });
    return sentry;
  },
  stop: (sentry) => {
    const client = sentry.getClient();
    if (client) client.getOptions().enabled = false;
    sentry.getIsolationScope().clear();
    sentry.getCurrentScope().clear();
  },
  resume: (sentry) => {
    const client = sentry.getClient();
    if (client) client.getOptions().enabled = true;
  },
});

const isEnabled = () =>
  Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN) && process.env.NODE_ENV !== 'test';

export const initSentry = () => {
  if (isEnabled()) sdk.init();
};

function contextOf(captureContext: unknown): {
  level?: string;
  extra?: Record<string, unknown>;
} {
  return typeof captureContext === 'object' && captureContext !== null ? captureContext : {};
}

const run = (call: (sentry: Sentry) => void) => {
  if (isEnabled()) sdk.run(call);
};

/** Calls go to Sentry once it is allowed and loaded; until then they are queued or dropped. */
const client: SentryClient = {
  addBreadcrumb: (breadcrumb, hint) => {
    recordBreadcrumb({
      category: breadcrumb.category,
      message: breadcrumb.message,
      level: breadcrumb.level,
      data: breadcrumb.data,
      type: breadcrumb.type,
    });
    run((sentry) => sentry.addBreadcrumb(breadcrumb, hint));
  },
  captureException: (exception, captureContext) => {
    const { level = 'error', extra } = contextOf(captureContext);
    recordBreadcrumb({
      category: 'exception',
      level,
      message: exception instanceof Error ? exception.message : String(exception),
      data: extra,
      type: 'exception',
    });
    run((sentry) => sentry.captureException(exception, captureContext));
    return '';
  },
  captureMessage: (message, captureContext) => {
    const { level = 'info', extra } = contextOf(captureContext);
    recordBreadcrumb({ category: 'message', level, message, data: extra, type: 'message' });
    run((sentry) => sentry.captureMessage(message, captureContext));
    return '';
  },
};

export const getSentry = (): SentryClient => client;

export const captureSentryException = (...args: Parameters<SentryClient['captureException']>) => {
  client.captureException(...args);
};

export const captureSentryMessage = (...args: Parameters<SentryClient['captureMessage']>) => {
  client.captureMessage(...args);
};
