import { AbortError, ApiClientError, AuthError, NetworkError, TimeoutError } from './errors';
import type { ApiError } from './types';

import { getApiBaseUrl, getPublicEnv } from '@/shared/config/env';

// Environment variables are embedded into the Next.js bundle at build time.
// Resolve them once so test suites that temporarily mutate process.env do not
// change the base URL halfway through an in-flight request.
export const API_BASE_URL = getApiBaseUrl().replace(/\/$/, '');
const TENANT_ID = getPublicEnv().tenantId;

/** Upper bounds for one request, including reading the body and any retry inside the client. */
export const REQUEST_TIMEOUT_MS = {
  read: 20_000,
  write: 30_000,
  download: 60_000,
  upload: 120_000,
} as const;

export function setTenantHeader(headers: Headers) {
  if (TENANT_ID && !headers.has('X-Tenant-ID')) headers.set('X-Tenant-ID', TENANT_ID);
}

export interface Deadline {
  signal: AbortSignal;
  /** Turns whatever fetch or a body read threw into one of the client's error classes. */
  toError: (error: unknown) => unknown;
  clear: () => void;
}

/**
 * One signal for the caller's cancellation and our time limit. `AbortSignal.any`/`timeout` would do,
 * but the supported browsers (Safari 16.4, Chrome 111) lack `any`.
 */
export function startDeadline(timeoutMs: number, callerSignal?: AbortSignal | null): Deadline {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onCallerAbort = () => controller.abort();
  if (callerSignal?.aborted) controller.abort();
  else callerSignal?.addEventListener('abort', onCallerAbort, { once: true });

  return {
    signal: controller.signal,
    toError: (error) => {
      if (timedOut) return new TimeoutError(undefined, { cause: error });
      if (callerSignal?.aborted || isAbortFailure(error)) {
        return new AbortError(undefined, { cause: error });
      }
      return error;
    },
    clear: () => {
      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', onCallerAbort);
    },
  };
}

/** `fetch` that rejects with `AbortError`, `TimeoutError` or `NetworkError` only. */
export async function executeFetch(
  path: string,
  init: RequestInit,
  deadline: Deadline,
): Promise<Response> {
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      credentials: 'include',
      signal: deadline.signal,
    });
  } catch (error) {
    const mapped = deadline.toError(error);
    throw mapped === error ? new NetworkError(undefined, { cause: error }) : mapped;
  }
}

function isAbortFailure(error: unknown): boolean {
  if (!(error instanceof Error || error instanceof DOMException)) return false;
  return error.name === 'AbortError' || /net::ERR_ABORTED/i.test(error.message);
}

/** `Retry-After` in milliseconds: delay-seconds or an HTTP date (RFC 9110). */
export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
  if (!value?.trim()) return undefined;
  if (/^\s*\d+\s*$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - now);
}

export async function createResponseError(response: Response): Promise<ApiClientError> {
  const errorBody = await safeParseJson<ApiError>(response);
  const message = errorBody?.error?.message || response.statusText || 'Request failed';
  const code = errorBody?.error?.code || 'UNKNOWN';
  const details = errorBody?.error?.details;

  const error =
    response.status === 401 || response.status === 403
      ? new AuthError(message, code, response.status, details)
      : new ApiClientError(message, code, response.status, details);
  error.retryAfterMs = parseRetryAfter(response.headers.get('Retry-After'));
  return error;
}

async function safeParseJson<T = unknown>(response: Response): Promise<T | null> {
  try {
    return await response.clone().json();
  } catch {
    return null;
  }
}
