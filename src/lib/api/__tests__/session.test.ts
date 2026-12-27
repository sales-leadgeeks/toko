import {
  apiClient,
  ApiClientError,
  AuthError,
  getAccessToken,
  NetworkError,
  setAccessToken,
  TimeoutError,
} from '../apiClient';
import { endSession, onSessionEvent, type SessionEvent } from '../session';

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

function jwt(sub: string, n = 0) {
  return `h.${btoa(JSON.stringify({ sub, n }))}.s`;
}

type Call = { path: string; headers: Headers };

/** A server that accepts only `valid` and rotates to `next` on refresh. */
function stubApi(handler: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const call = { path: new URL(url).pathname, headers: new Headers(init.headers) };
      calls.push(call);
      return handler(call);
    }),
  );
  return { calls, count: (suffix: string) => calls.filter((c) => c.path.endsWith(suffix)).length };
}

describe('session refresh', () => {
  let events: SessionEvent[];
  let unsubscribe: () => void;

  beforeEach(() => {
    localStorage.clear();
    setAccessToken('old');
    events = [];
    unsubscribe = onSessionEvent((event) => events.push(event));
  });

  afterEach(() => {
    unsubscribe();
    setAccessToken(null);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shares one refresh between concurrent 401s and repeats each request once', async () => {
    const api = stubApi(async ({ path, headers }) => {
      if (path.endsWith('/auth/refresh')) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        // The API sends this answer without the `data` envelope.
        return json({ accessToken: 'new' });
      }
      return headers.get('Authorization') === 'Bearer new' ? json({ data: path }) : json({}, 401);
    });

    const paths = ['/orders', '/favorites', '/users/me/addresses'];
    const results = await Promise.all(
      paths.map((path) => apiClient<{ data: string }>(path, { requiresAuth: true })),
    );

    expect(results).toHaveLength(3);
    expect(api.count('/auth/refresh')).toBe(1);
    expect(api.calls).toHaveLength(7);
    expect(getAccessToken()).toBe('new');
    expect(events).toEqual([]);
  });

  it('sends the refused token with the refresh, so a missing CSRF cookie cannot end the session', async () => {
    document.cookie = 'X-CSRF-Token=; Path=/; Max-Age=0';
    const api = stubApi(({ path, headers }) => {
      if (path.endsWith('/auth/refresh')) return json({ accessToken: 'new' });
      return headers.get('Authorization') === 'Bearer new' ? json({ data: 1 }) : json({}, 401);
    });

    await apiClient('/orders', { requiresAuth: true });

    const refresh = api.calls.find((call) => call.path.endsWith('/auth/refresh'));
    expect(refresh?.headers.get('Authorization')).toBe('Bearer old');
  });

  it('does not loop when the API refuses the new token too, and ends the session', async () => {
    const api = stubApi(({ path }) =>
      path.endsWith('/auth/refresh') ? json({ accessToken: 'new' }) : json({}, 401),
    );

    await expect(apiClient('/orders', { requiresAuth: true })).rejects.toBeInstanceOf(AuthError);
    expect(api.calls).toHaveLength(3);
    expect(events).toEqual(['expired']);
  });

  it('ends the session when the refresh is refused', async () => {
    const api = stubApi(() => json({ error: { code: 'UNAUTHORIZED', message: 'no' } }, 401));

    await expect(apiClient('/orders', { requiresAuth: true })).rejects.toBeInstanceOf(AuthError);
    expect(api.count('/auth/refresh')).toBe(1);
    expect(getAccessToken()).toBeNull();
    expect(events).toEqual(['expired']);
  });

  it('keeps the session when the refresh fails for another reason', async () => {
    stubApi(({ path }) =>
      path.endsWith('/auth/refresh') ? json({}, 503) : json({ error: { code: 'X' } }, 401),
    );

    await expect(apiClient('/orders', { requiresAuth: true })).rejects.toMatchObject({
      status: 503,
    });
    expect(getAccessToken()).toBe('old');
    expect(events).toEqual([]);
  });

  it('uses the token another tab refreshed instead of refreshing again', async () => {
    setAccessToken(jwt('u1'));
    const fresh = jwt('u1', 1);
    const api = stubApi(({ headers }) => {
      if (headers.get('Authorization') === `Bearer ${fresh}`) return json({ data: 1 });
      localStorage.setItem('accessToken', fresh);
      return json({}, 401);
    });

    await apiClient('/orders', { requiresAuth: true });
    expect(api.count('/auth/refresh')).toBe(0);
  });

  it('waits for the cookie of a renewal that the page before was left in', async () => {
    const fresh = jwt('u1', 2);
    setAccessToken(jwt('u1'));
    localStorage.setItem('toko:refresh-started', String(Date.now() - 100));
    let refreshes = 0;
    stubApi(({ path, headers }) => {
      if (path.endsWith('/auth/refresh')) {
        refreshes += 1;
        return refreshes === 1 ? json({}, 401) : json({ accessToken: fresh });
      }
      return headers.get('Authorization') === `Bearer ${fresh}` ? json({ data: 1 }) : json({}, 401);
    });

    await expect(apiClient('/orders', { requiresAuth: true })).resolves.toEqual({ data: 1 });
    expect(refreshes).toBe(2);
    expect(events).toEqual([]);
    expect(localStorage.getItem('toko:refresh-started')).toBeNull();
  });

  it('never repeats a request as another user', async () => {
    setAccessToken(jwt('u1'));
    const api = stubApi(() => {
      localStorage.setItem('accessToken', jwt('u2'));
      return json({}, 401);
    });

    await expect(apiClient('/orders', { requiresAuth: true })).rejects.toBeInstanceOf(AuthError);
    expect(api.calls).toHaveLength(1);
    expect(events).toEqual(['switched']);
  });

  it('does not revive a session from the refresh cookie after a sign-out', async () => {
    const api = stubApi(() => json({}, 401));
    endSession('signed-out');

    await expect(apiClient('/orders', { requiresAuth: true })).rejects.toBeInstanceOf(AuthError);
    expect(api.count('/auth/refresh')).toBe(0);
  });

  it('reports what other tabs do', () => {
    setAccessToken(jwt('u1'));
    unsubscribe();
    unsubscribe = onSessionEvent((event) => events.push(event));
    const change = (key: string, oldValue: string | null, newValue: string | null) =>
      window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue }));

    change('toko:session-ended', null, 'signed-out:1');
    change('toko:session-ended', null, 'expired:2');
    change('accessToken', null, jwt('u1', 2));
    change('accessToken', jwt('u1', 2), jwt('u1', 3));
    change('accessToken', null, jwt('u2'));
    change('theme', null, 'dark');

    expect(events).toEqual(['signed-out', 'expired', 'renewed', 'switched']);
  });

  it('notices that somebody else signs in after this session expired here', () => {
    setAccessToken(jwt('u1'));
    endSession('expired');
    const signIn = (sub: string) =>
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'accessToken', oldValue: null, newValue: jwt(sub) }),
      );
    signIn('u1');
    expect(events).toEqual(['expired', 'renewed']);
    endSession('expired');
    signIn('u2');
    expect(events).toEqual(['expired', 'renewed', 'expired', 'switched']);
  });

  it('forgets who used the tab once they sign out', () => {
    setAccessToken(jwt('u1'));
    endSession('signed-out');
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'accessToken', oldValue: null, newValue: jwt('u2') }),
    );
    expect(events).toEqual(['signed-out', 'renewed']);
  });

  it('gives up on a silent server, also while the body is read', async () => {
    vi.useFakeTimers();
    const pending = (signal: AbortSignal) =>
      new Promise<never>((_, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')));
      });
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init: RequestInit) => pending(init.signal!)),
    );
    const silent = expect(apiClient('/products')).rejects.toBeInstanceOf(TimeoutError);
    await vi.advanceTimersByTimeAsync(20_000);
    await silent;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => ({
        ok: true,
        status: 200,
        json: () => pending(init.signal!),
      })),
    );
    const stalled = expect(apiClient('/products', { timeoutMs: 500 })).rejects.toBeInstanceOf(
      NetworkError,
    );
    await vi.advanceTimersByTimeAsync(500);
    await stalled;
  });

  it('reads Retry-After', async () => {
    stubApi(
      () => new Response('rate limit exceeded', { status: 429, headers: { 'Retry-After': '7' } }),
    );
    const error = await apiClient('/products').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiClientError);
    expect((error as ApiClientError).retryAfterMs).toBe(7000);
  });
});
