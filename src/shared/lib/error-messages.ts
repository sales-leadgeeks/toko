'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect } from 'react';

import { ApiClientError, NetworkError, TimeoutError } from '@/lib/api/errors';

/**
 * The one mapping from a failed request to user text (`errors.api.*`). The API's own messages are
 * English and technical, so they are never shown: a known code picks its text, any other answer
 * falls back to its HTTP status.
 */
const MESSAGE_CODES = [
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'BAD_REQUEST',
  'VALIDATION_ERROR',
  'CONFLICT',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_FILE',
  'RATE_LIMIT_EXCEEDED',
  'INTERNAL',
  'UNAVAILABLE',
  'OFFLINE',
  'NETWORK',
  'TIMEOUT',
  'SECURITY_CHECK',
  'IN_PROGRESS',
  'ALREADY_EXISTS',
  'INVALID_CREDENTIALS',
  'WEAK_PASSWORD',
  'INVALID_TOKEN',
  'EMAIL_ALREADY_USED',
  'REGISTERED_LOGIN_FAILED',
  'CART_EXPIRED',
  'OUT_OF_STOCK',
  'PRODUCT_UNAVAILABLE',
  'SHIPPING_UNAVAILABLE',
  'SHIPPING_COST_CHANGED',
  'ORDER_STATUS_CHANGED',
  'PAYMENT_NOT_CONFIGURED',
  'INSUFFICIENT_POINTS',
  'VOUCHER_INVALID',
  'VOUCHER_MIN_SPEND',
  'VOUCHER_ALREADY_USED',
] as const;

type MessageCode = (typeof MESSAGE_CODES)[number];

const ALIASES: Record<string, MessageCode> = {
  CSRF_TOKEN_MISSING: 'SECURITY_CHECK',
  IDEMPOTENT_REPLAY: 'IN_PROGRESS',
  REPLAY: 'IN_PROGRESS',
  INTENT_IN_PROGRESS: 'IN_PROGRESS',
  INSUFFICIENT_BALANCE: 'INSUFFICIENT_POINTS',
  SHIPPING_SERVICE_INVALID: 'SHIPPING_UNAVAILABLE',
  SHIPPING_ERROR: 'SHIPPING_UNAVAILABLE',
  VALIDATION_FAILED: 'VALIDATION_ERROR',
  RETURN_EXISTS: 'ALREADY_EXISTS',
};

const STATUS_CODES: Record<number, MessageCode> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  408: 'TIMEOUT',
  409: 'CONFLICT',
  410: 'NOT_FOUND',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_FILE',
  422: 'VALIDATION_ERROR',
  429: 'RATE_LIMIT_EXCEEDED',
  502: 'UNAVAILABLE',
  503: 'UNAVAILABLE',
  504: 'TIMEOUT',
};

export type ErrorMessageKey = `api.${MessageCode}` | 'api.RATE_LIMIT_WAIT' | 'unknown';

/** The `errors` translator (`useTranslations('errors')`), narrowed to the keys used here. */
export type ErrorMessageTranslator = (key: ErrorMessageKey, values?: { seconds: number }) => string;

interface ErrorDescription {
  key: ErrorMessageKey;
  values?: { seconds: number };
}

function codeFor(code: string | undefined, status: number, message: string): MessageCode {
  if (code && (MESSAGE_CODES as readonly string[]).includes(code)) return code as MessageCode;
  if (code && Object.hasOwn(ALIASES, code)) return ALIASES[code];
  // The CSRF middleware answers plain text, without a code.
  if (status === 403 && /csrf/i.test(message)) return 'SECURITY_CHECK';
  return STATUS_CODES[status] ?? (status >= 500 ? 'INTERNAL' : 'BAD_REQUEST');
}

/** `{ error: { code, message }, status }`, the shape `fetchWithCreds` rejects with. */
function legacyApiError(error: unknown) {
  if (typeof error !== 'object' || error === null || !('status' in error)) return null;
  const { status, error: body } = error as {
    status: unknown;
    error?: { code?: string; message?: string };
  };
  return typeof status === 'number' ? { status, code: body?.code, message: body?.message } : null;
}

/** The catalog key for a failed request, or null when `error` is not one. */
export function describeError(error: unknown): ErrorDescription | null {
  if (error instanceof TimeoutError) return { key: 'api.TIMEOUT' };
  if (error instanceof NetworkError) {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    return { key: offline ? 'api.OFFLINE' : 'api.NETWORK' };
  }

  const retryAfterMs = error instanceof ApiClientError ? error.retryAfterMs : undefined;
  const failure = error instanceof ApiClientError ? error : legacyApiError(error);
  if (!failure) return null;

  const code = codeFor(failure.code, failure.status, failure.message ?? '');
  if (code === 'RATE_LIMIT_EXCEEDED' && retryAfterMs) {
    return {
      key: 'api.RATE_LIMIT_WAIT',
      values: { seconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) },
    };
  }
  return { key: `api.${code}` };
}

/** Whether the request failed for lack of a connection or an answer, not for what it asked. */
export function isConnectionError(error: unknown): boolean {
  return error instanceof NetworkError;
}

/**
 * User text for any thrown value: the mapped text of a failed request, or the message of an error
 * our own code threw (already localized). Errors of the runtime or a library (`TypeError`,
 * `ZodError`) are written for developers and get `fallback`.
 */
export function errorMessage(error: unknown, t: ErrorMessageTranslator, fallback?: string): string {
  const description = describeError(error);
  if (description) return t(description.key, description.values);
  if (error instanceof Error && error.name === 'Error' && error.message.trim()) {
    return error.message;
  }
  return fallback ?? t('unknown');
}

/** Returns a function that turns an error into text in the active locale. */
export function useErrorMessage(): (error: unknown, fallback?: string) => string {
  const t = useTranslations('errors');
  return useCallback((error, fallback) => errorMessage(error, t, fallback), [t]);
}

const DETAILED_KEYS: readonly ErrorMessageKey[] = [
  'api.BAD_REQUEST',
  'api.VALIDATION_ERROR',
  'api.CONFLICT',
];

/**
 * `useErrorMessage` for the admin area: a refused input keeps the API's own sentence ("voucher code
 * already exists"), which names the field, because staff cannot act on the general text.
 */
export function useAdminErrorText(): (error: unknown, fallback?: string) => string {
  const t = useTranslations('errors');
  return useCallback(
    (error, fallback) => {
      const key = describeError(error)?.key;
      const detail = error instanceof ApiClientError ? error.message.trim() : '';
      return key && DETAILED_KEYS.includes(key) && detail
        ? detail
        : errorMessage(error, t, fallback);
    },
    [t],
  );
}

let registeredTranslator: ErrorMessageTranslator | null = null;

/** Gives code outside React (`normalizeError`) the active locale's `errors` translator. */
export function registerErrorTranslator(t: ErrorMessageTranslator | null) {
  registeredTranslator = t;
}

export function getErrorTranslator(): ErrorMessageTranslator | null {
  return registeredTranslator;
}

/** Mounted once in the root layout, inside the next-intl provider. */
export function ErrorMessages() {
  const t = useTranslations('errors');
  useEffect(() => registerErrorTranslator(t), [t]);
  return null;
}
