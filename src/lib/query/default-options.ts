import type { DefaultOptions } from '@tanstack/react-query';

import { ApiClientError, NetworkError } from '@/lib/api/errors';

const MAX_RETRIES = 2;
/** A longer `Retry-After` is left to the user, who sees how long to wait. */
const MAX_AUTOMATIC_WAIT_MS = 10_000;

function statusOf(error: unknown): number | undefined {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : undefined;
}

/**
 * Retries only what may succeed unchanged: a dropped connection, a timeout, a 5xx, and one 429 when
 * the API says the wait is short. Any other 4xx, or an answer that does not parse, is final.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiClientError && error.status === 429) {
    const wait = error.retryAfterMs;
    return failureCount < 1 && wait !== undefined && wait <= MAX_AUTOMATIC_WAIT_MS;
  }
  if (failureCount >= MAX_RETRIES) return false;
  if (error instanceof NetworkError) return navigator.onLine;
  return (statusOf(error) ?? 0) >= 500;
}

export function queryRetryDelay(failureCount: number, error: unknown): number {
  const backoff = Math.min(1000 * 2 ** failureCount, 8000);
  const wait = error instanceof ApiClientError ? error.retryAfterMs : undefined;
  return wait === undefined ? backoff : Math.min(Math.max(wait, backoff), MAX_AUTOMATIC_WAIT_MS);
}

export const defaultQueryOptions: DefaultOptions = {
  queries: {
    refetchOnWindowFocus: false,
    retry: shouldRetryQuery,
    retryDelay: queryRetryDelay,
    // 'online' (the default) pauses requests while offline, which looks like endless loading. Let
    // them fail with a message and a retry instead, and refetch once the connection is back.
    networkMode: 'always',
    refetchOnReconnect: true,
  },
  mutations: {
    // A write may have been processed even without an answer: only the user repeats it.
    retry: false,
    networkMode: 'always',
  },
};
