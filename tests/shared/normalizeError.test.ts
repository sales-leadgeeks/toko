import { createTranslator } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as z from 'zod';

import { TEST_MESSAGES } from '../utils/next-intl-mock';

import { ApiClientError, AuthError, NetworkError, TimeoutError } from '@/lib/api/apiClient';
import { errorMessage } from '@/shared/lib/error-messages';
import { normalizeError } from '@/shared/lib/normalizeError';

const en = createTranslator({ locale: 'en', messages: TEST_MESSAGES.en, namespace: 'errors' });

describe('normalizeError', () => {
  afterEach(() => vi.restoreAllMocks());

  it('never shows the technical text of the API', () => {
    expect(normalizeError(new ApiClientError('pq: deadlock detected', 'INTERNAL', 500))).toBe(
      'Terjadi gangguan di server kami. Silakan coba lagi nanti.',
    );
  });

  it.each([
    [new ApiClientError('x', 'LIST_FAILED', 500), 'INTERNAL'],
    [new ApiClientError('x', 'UNKNOWN', 503), 'UNAVAILABLE'],
    [new ApiClientError('x', 'INVALID_BODY', 400), 'BAD_REQUEST'],
    [new ApiClientError('x', 'UNKNOWN', 409), 'CONFLICT'],
    [new ApiClientError('x', 'UNKNOWN', 413), 'PAYLOAD_TOO_LARGE'],
    [new AuthError('x', 'TENANT_FORBIDDEN', 403), 'FORBIDDEN'],
    [new AuthError('missing csrf token', 'UNKNOWN', 403), 'SECURITY_CHECK'],
    [new ApiClientError('x', 'INVALID_CREDENTIALS', 401), 'INVALID_CREDENTIALS'],
    [{ error: { code: 'INTENT_IN_PROGRESS', message: 'x' }, status: 409 }, 'IN_PROGRESS'],
    [new TimeoutError(), 'TIMEOUT'],
    [new NetworkError(), 'NETWORK'],
  ] as const)('maps %o to its text in both languages', (error, key) => {
    expect(normalizeError(error)).toBe(TEST_MESSAGES.id.errors.api[key]);
    expect(errorMessage(error, en)).toBe(TEST_MESSAGES.en.errors.api[key]);
  });

  it('says so when the device is offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(normalizeError(new NetworkError())).toBe(TEST_MESSAGES.id.errors.api.OFFLINE);
  });

  it('names the wait of a rate limit when the API sends one', () => {
    const error = new ApiClientError('rate limit exceeded', 'UNKNOWN', 429);
    expect(errorMessage(error, en)).toBe('Too many attempts. Please wait a moment and try again.');
    error.retryAfterMs = 29_400;
    expect(errorMessage(error, en)).toBe('Too many attempts. Try again in 30 seconds.');
  });

  it('keeps messages our own code wrote for the user', () => {
    expect(normalizeError(new Error('Alamat tidak ditemukan'))).toBe('Alamat tidak ditemukan');
  });

  it('falls back for errors meant for developers', () => {
    const parse = z.object({ id: z.string() }).safeParse({ id: 1 });
    for (const error of [parse.error, new TypeError("Cannot read 'x' of undefined"), {}, null]) {
      expect(normalizeError(error)).toBe('Terjadi kesalahan. Silakan coba lagi.');
      expect(normalizeError(error, 'Gagal menyimpan')).toBe('Gagal menyimpan');
    }
  });
});
