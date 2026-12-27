import { queryRetryDelay, shouldRetryQuery } from './default-options';

import { ApiClientError, NetworkError, TimeoutError } from '@/lib/api/errors';

const failure = (status: number, retryAfterMs?: number) =>
  Object.assign(new ApiClientError('x', 'X', status), { retryAfterMs });

describe('query retries', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([400, 401, 403, 404, 409, 422])('never retries a %i', (status) => {
    expect(shouldRetryQuery(0, failure(status))).toBe(false);
  });

  it('retries a 5xx, a timeout and a dropped connection twice', () => {
    for (const error of [failure(503), { status: 500 }, new TimeoutError(), new NetworkError()]) {
      expect([0, 1, 2].map((count) => shouldRetryQuery(count, error))).toEqual([true, true, false]);
    }
  });

  it('does not retry while offline or after an unreadable answer', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(shouldRetryQuery(0, new NetworkError())).toBe(false);
    expect(shouldRetryQuery(0, new Error('unexpected shape'))).toBe(false);
  });

  it('waits as long as a 429 asks, once, when that is short', () => {
    expect(shouldRetryQuery(0, failure(429))).toBe(false);
    expect(shouldRetryQuery(0, failure(429, 60_000))).toBe(false);
    expect(shouldRetryQuery(0, failure(429, 4000))).toBe(true);
    expect(shouldRetryQuery(1, failure(429, 4000))).toBe(false);
    expect(queryRetryDelay(0, failure(429, 4000))).toBe(4000);
    expect(queryRetryDelay(3, failure(500))).toBe(8000);
  });
});
