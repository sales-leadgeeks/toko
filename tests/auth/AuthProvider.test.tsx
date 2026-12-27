import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
  type RenderOptions,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';

import { AuthProvider, useAuth } from '@/components/providers/AuthProvider';
import { adminKeys } from '@/entities/admin/keys';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { alertsKeys } from '@/entities/alerts/keys';
import {
  AbortError,
  ApiClientError,
  AuthError,
  NetworkError,
  getAccessToken,
  setAccessToken,
} from '@/lib/api/apiClient';
import { authApi, cartApi } from '@/lib/api/services';
import { endSession } from '@/lib/api/session';
import { AccountConsentSync } from '@/shared/consent/AccountConsentSync';
import { __resetConsentForTests, consentStatus, saveConsentChoices } from '@/shared/consent/store';
import { useSavedForLaterStore } from '@/stores/saved-for-later-store';

const { release, getPreferences } = vi.hoisted(() => ({
  release: vi.fn(),
  getPreferences: vi.fn(),
}));
vi.mock('@/entities/web-push/release', () => ({ releasePushSubscription: release }));
vi.mock('@/lib/api/services/privacy', () => ({ privacyApi: { getPreferences } }));

vi.mock('@/lib/api/services', () => ({
  authApi: {
    getCurrentUser: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    logoutAllSessions: vi.fn(),
    refresh: vi.fn(),
    register: vi.fn(),
    updateProfile: vi.fn(),
  },
  cartApi: {
    getActiveCart: vi.fn(),
  },
}));

function AuthState() {
  const { isLoading } = useAuth();
  return <div>{isLoading ? 'loading' : 'ready'}</div>;
}

function renderProvider(
  children: ReactNode = <AuthState />,
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  options?: RenderOptions,
) {
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>,
    options,
  );
}

describe('AuthProvider initialization', () => {
  beforeEach(() => {
    vi.mocked(cartApi.getActiveCart).mockResolvedValue(null as never);
    setAccessToken(null);
    localStorage.setItem('accessToken', 'persisted-token');
  });

  afterEach(() => {
    setAccessToken(null);
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('preserves the access token when rapid navigation aborts initialization', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(authApi.getCurrentUser).mockRejectedValue(new AbortError('Navigation cancelled'));

    renderProvider();

    await screen.findByText('ready');
    expect(localStorage.getItem('accessToken')).toBe('persisted-token');
  });

  it('preserves the access token during a transient network failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(authApi.getCurrentUser).mockRejectedValue(new NetworkError('Offline'));

    renderProvider();

    await screen.findByText('ready');
    expect(localStorage.getItem('accessToken')).toBe('persisted-token');
  });

  it('forgets what this tab stored when another tab signs in as somebody else', async () => {
    // jsdom cannot reload and says so.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const token = (sub: string) => `h.${btoa(JSON.stringify({ sub }))}.s`;
    setAccessToken(token('u1'));
    vi.mocked(authApi.getCurrentUser).mockResolvedValue({ id: 'u1', name: 'A' } as never);
    renderProvider();
    await screen.findByText('ready');
    sessionStorage.setItem('checkout:draft', '{"receiverName":"A"}');

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'accessToken', newValue: token('u2') }),
      );
    });

    expect(sessionStorage.getItem('checkout:draft')).toBeNull();
  });

  describe('when the user cannot be loaded', () => {
    const user = { id: 'u1', name: 'Jane', email: 'jane@shop.id', createdAt: '2026-01-01' };

    function Session() {
      const {
        user: current,
        isLoading,
        isAuthenticated,
        isSessionUnknown,
        retrySession,
      } = useAuth();
      return (
        <>
          <p>{isLoading ? 'loading' : isSessionUnknown ? 'unknown' : (current?.name ?? 'guest')}</p>
          <p>authenticated: {String(isAuthenticated)}</p>
          <button type="button" onClick={retrySession}>
            retry
          </button>
        </>
      );
    }

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => vi.useRealTimers());

    it('says so instead of calling the visitor a guest, and tries again by itself', async () => {
      vi.useFakeTimers();
      vi.mocked(authApi.getCurrentUser)
        .mockRejectedValueOnce(new ApiClientError('down', 'INTERNAL', 503))
        .mockRejectedValueOnce(new NetworkError('Offline'))
        .mockResolvedValue(user);
      renderProvider(<Session />);
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(screen.getByText('unknown')).toBeVisible();
      expect(screen.getByText('authenticated: false')).toBeVisible();

      await act(() => vi.advanceTimersByTimeAsync(1_000));
      expect(authApi.getCurrentUser).toHaveBeenCalledTimes(2);
      expect(screen.getByText('unknown')).toBeVisible();

      await act(() => vi.advanceTimersByTimeAsync(2_000));
      expect(screen.getByText('Jane')).toBeVisible();
      await act(() => vi.advanceTimersByTimeAsync(60_000));
      expect(authApi.getCurrentUser).toHaveBeenCalledTimes(3);
    });

    it('stops after a few attempts, and starts again when the connection is back or on demand', async () => {
      vi.useFakeTimers();
      vi.mocked(authApi.getCurrentUser).mockRejectedValue(new NetworkError('Offline'));
      renderProvider(<Session />);
      await act(() => vi.advanceTimersByTimeAsync(10 * 60_000));
      const attempts = vi.mocked(authApi.getCurrentUser).mock.calls.length;
      expect(attempts).toBeLessThanOrEqual(6);
      await act(() => vi.advanceTimersByTimeAsync(10 * 60_000));
      expect(authApi.getCurrentUser).toHaveBeenCalledTimes(attempts);

      await act(async () => {
        window.dispatchEvent(new Event('online'));
      });
      expect(authApi.getCurrentUser).toHaveBeenCalledTimes(attempts + 1);

      vi.mocked(authApi.getCurrentUser).mockResolvedValue(user);
      await act(async () => screen.getByRole('button', { name: 'retry' }).click());
      expect(screen.getByText('Jane')).toBeVisible();
    });

    it('waits for the latest attempt when loading starts twice', async () => {
      const answers: ((value: typeof user) => void)[] = [];
      vi.mocked(authApi.getCurrentUser).mockImplementation(
        () => new Promise((resolve) => answers.push(resolve)),
      );
      renderProvider(<Session />, undefined, { reactStrictMode: true });
      await waitFor(() => expect(answers).toHaveLength(2));
      await act(async () => answers[0](user));
      expect(screen.getByText('loading')).toBeVisible();
      await act(async () => answers[1](user));
      expect(screen.getByText('Jane')).toBeVisible();
    });

    it('is a guest again after a refusal', async () => {
      vi.mocked(authApi.getCurrentUser)
        .mockRejectedValueOnce(new NetworkError('Offline'))
        .mockRejectedValue(new AuthError('Unauthorized', 'UNAUTHORIZED', 401));
      renderProvider(<Session />);
      await screen.findByText('unknown');
      await userEvent.click(screen.getByRole('button', { name: 'retry' }));
      expect(await screen.findByText('guest')).toBeVisible();
    });

    it('keeps optional processing off until the account has answered', async () => {
      __resetConsentForTests();
      saveConsentChoices({ analytics: true, personalization: true });
      getPreferences.mockResolvedValue({ analyticsTracking: false, dataProcessing: true });
      vi.mocked(authApi.getCurrentUser).mockRejectedValueOnce(new NetworkError('Offline'));
      vi.mocked(authApi.getCurrentUser).mockResolvedValue(user);
      renderProvider(
        <>
          <Session />
          <AccountConsentSync />
        </>,
      );
      await screen.findByText('unknown');
      expect(consentStatus('analytics')).toBe('pending');
      await userEvent.click(screen.getByRole('button', { name: 'retry' }));
      await screen.findByText('Jane');
      await waitFor(() => expect(consentStatus('analytics')).toBe('refused'));
      expect(consentStatus('personalization')).toBe('granted');
    });
  });

  it('evicts the access token after an explicit unauthorized response', async () => {
    vi.mocked(authApi.getCurrentUser).mockRejectedValue(
      new AuthError('Unauthorized', 'UNAUTHORIZED', 401),
    );

    renderProvider();

    await screen.findByText('ready');
    await waitFor(() => expect(localStorage.getItem('accessToken')).toBeNull());
  });
});

describe('AuthProvider logout', () => {
  afterEach(() => {
    setAccessToken(null);
    vi.clearAllMocks();
  });

  it("removes the user's cached alerts so the next account cannot see them", async () => {
    vi.mocked(cartApi.getActiveCart).mockResolvedValue(null as never);
    vi.mocked(authApi.getCurrentUser).mockResolvedValue({ id: 'u1' } as never);
    vi.mocked(authApi.logout).mockResolvedValue(undefined as never);
    localStorage.setItem('accessToken', 'persisted-token');
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(alertsKeys.product('p1'), [{ id: 'a1' }]);
    queryClient.setQueryData(alertsKeys.everything(), [{ id: 'a1' }]);
    queryClient.setQueryData(alertsKeys.list({ page: 1 }), { data: [] });
    function LogoutButton() {
      const { logout } = useAuth();
      return (
        <button type="button" onClick={() => void logout()}>
          logout
        </button>
      );
    }

    renderProvider(<LogoutButton />, queryClient);
    await act(async () => {
      screen.getByRole('button', { name: 'logout' }).click();
    });
    await waitFor(() => expect(authApi.logout).toHaveBeenCalled());
    await waitFor(() =>
      expect(queryClient.getQueriesData({ queryKey: alertsKeys.all })).toEqual([]),
    );
  });
});

describe('AuthProvider session actions', () => {
  const loginUser = { id: 'u1', name: 'Jane', email: 'jane@shop.id', createdAt: '2026-01-01' };

  let queryClient: QueryClient;

  function renderAuth() {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    );
    return renderHook(() => ({ ...useAuth(), access: useAdminAccess() }), { wrapper });
  }

  async function signedIn() {
    const hook = renderAuth();
    await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
    await act(() => hook.result.current.login({ email: 'jane@shop.id', password: 'secret' }));
    return hook;
  }

  beforeEach(() => {
    localStorage.clear();
    setAccessToken(null);
    vi.mocked(cartApi.getActiveCart).mockResolvedValue(null as never);
    vi.mocked(authApi.login).mockImplementation(async () => {
      setAccessToken('fresh-token');
      return { user: loginUser, accessToken: 'fresh-token' };
    });
  });

  afterEach(() => {
    setAccessToken(null);
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('reads the tenant role from /auth/me after login', async () => {
    vi.mocked(authApi.getCurrentUser).mockResolvedValue({
      ...loginUser,
      roles: ['customer'],
      role: 'support',
      permissions: ['support:read'],
    });
    const { result } = await signedIn();

    expect(authApi.getCurrentUser).toHaveBeenCalled();
    expect(result.current.user?.role).toBe('support');
    expect(result.current.isAdmin).toBe(true);
  });

  it('keeps the login user when /auth/me fails right after login', async () => {
    vi.mocked(authApi.getCurrentUser).mockRejectedValue(new NetworkError('Offline'));
    const { result } = await signedIn();

    expect(result.current.user?.email).toBe('jane@shop.id');
    expect(result.current.isAdmin).toBe(false);
  });

  it('signs this device out after revoking every session', async () => {
    vi.mocked(authApi.getCurrentUser).mockResolvedValue(loginUser);
    vi.mocked(authApi.logoutAllSessions).mockResolvedValue(undefined);
    const { result } = await signedIn();
    expect(getAccessToken()).toBe('fresh-token');

    await act(() => result.current.logoutAll());

    expect(authApi.logoutAllSessions).toHaveBeenCalledTimes(1);
    expect(authApi.logout).not.toHaveBeenCalled();
    expect(getAccessToken()).toBeNull();
    expect(result.current.user).toBeNull();
  });

  it('stops notifications on every device when every session is revoked', async () => {
    vi.mocked(authApi.getCurrentUser).mockResolvedValue(loginUser);
    vi.mocked(authApi.logoutAllSessions).mockResolvedValue(undefined);
    const { result } = await signedIn();
    release.mockImplementation(async () => {
      // The API still needs to know who asks.
      expect(getAccessToken()).toBe('fresh-token');
    });

    await act(() => result.current.logoutAll());
    expect(release).toHaveBeenCalledExactlyOnceWith({ everyDevice: true });
  });

  it('hands out the same functions on every render', async () => {
    vi.mocked(authApi.getCurrentUser).mockResolvedValue(loginUser);
    const { result } = renderAuth();
    const functionsOf = (context: object) =>
      Object.entries(context).filter(([, value]) => typeof value === 'function');
    const { access: _before, ...first } = result.current;
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(() => result.current.login({ email: 'jane@shop.id', password: 'secret' }));
    const { access: _after, ...last } = result.current;

    expect(last.user).not.toBe(first.user);
    expect(functionsOf(first).length).toBeGreaterThan(5);
    functionsOf(first).forEach(([name, fn]) => {
      expect(last[name as keyof typeof last], name).toBe(fn);
    });
  });

  it('keeps the session when revoking every session fails', async () => {
    vi.mocked(authApi.getCurrentUser).mockResolvedValue(loginUser);
    vi.mocked(authApi.logoutAllSessions).mockRejectedValue(new NetworkError('Offline'));
    const { result } = await signedIn();
    release.mockClear();

    await act(async () => {
      await expect(result.current.logoutAll()).rejects.toThrow('Offline');
    });
    expect(release).not.toHaveBeenCalled();

    expect(getAccessToken()).toBe('fresh-token');
    expect(result.current.user?.email).toBe('jane@shop.id');
  });

  describe('profile save', () => {
    // PATCH /users/me echoes the user with global `roles` but without the
    // tenant `role`/`permissions`, which only GET /auth/me returns.
    function patchEchoes(roles: string[]) {
      vi.mocked(authApi.updateProfile).mockImplementation(async (data) => ({
        ...loginUser,
        name: data.name,
        roles,
      }));
    }

    it('keeps the tenant role of a manager without a global admin role', async () => {
      vi.mocked(authApi.getCurrentUser).mockResolvedValue({
        ...loginUser,
        roles: ['customer'],
        role: 'manager',
        permissions: ['orders:read', 'catalog:read', 'analytics:read'],
      });
      patchEchoes(['customer']);
      const { result } = await signedIn();
      expect(result.current.access.canEnter).toBe(true);

      let saved: Awaited<ReturnType<typeof result.current.updateProfile>> | undefined;
      await act(async () => {
        saved = await result.current.updateProfile({ name: 'Jane Doe' });
      });

      expect(result.current.user?.name).toBe('Jane Doe');
      expect(saved?.role).toBe('manager');
      expect(result.current.access.role).toBe('manager');
      expect(result.current.access.canEnter).toBe(true);
      expect(result.current.access.can('orders:read')).toBe(true);
      expect(result.current.access.can('staff:read')).toBe(false);
      expect(result.current.isAdmin).toBe(true);
    });

    it('keeps a revoked global admin locked out of the admin area', async () => {
      vi.mocked(authApi.getCurrentUser).mockResolvedValue({
        ...loginUser,
        roles: ['admin'],
        role: 'customer',
        permissions: [],
      });
      patchEchoes(['admin']);
      const { result } = await signedIn();
      expect(result.current.access.canEnter).toBe(false);

      await act(async () => {
        await result.current.updateProfile({ name: 'Jane Doe' });
      });

      expect(result.current.user?.name).toBe('Jane Doe');
      expect(result.current.user?.permissions).toEqual([]);
      expect(result.current.access.canEnter).toBe(false);
      expect(result.current.access.isPlatformAdmin).toBe(false);
      expect(result.current.access.can('catalog:read')).toBe(false);
      expect(result.current.isAdmin).toBe(false);
    });
  });

  it('drops cached admin data on sign-out', async () => {
    vi.mocked(authApi.getCurrentUser).mockResolvedValue(loginUser);
    vi.mocked(authApi.logout).mockResolvedValue(undefined as never);
    const { result } = await signedIn();
    queryClient.setQueryData(adminKeys.categories(), [{ id: 'c1' }]);

    await act(() => result.current.logout());

    expect(queryClient.getQueryData(adminKeys.categories())).toBeUndefined();
  });

  it('signs out locally even when the API cannot be reached, and revokes the session later', async () => {
    vi.mocked(authApi.getCurrentUser).mockResolvedValue(loginUser);
    vi.mocked(authApi.logout).mockRejectedValueOnce(new NetworkError('Offline'));
    const { result } = await signedIn();

    await act(() => result.current.logout());
    expect(result.current.user).toBeNull();
    expect(getAccessToken()).toBeNull();

    vi.mocked(authApi.logout).mockResolvedValue(undefined);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(authApi.logout).toHaveBeenCalledTimes(2);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(authApi.logout).toHaveBeenCalledTimes(2);
  });

  it('leaves nothing of the user behind on sign-out, but keeps device choices', async () => {
    vi.mocked(authApi.getCurrentUser).mockResolvedValue(loginUser);
    vi.mocked(authApi.logout).mockResolvedValue(undefined);
    const { result } = await signedIn();
    queryClient.setQueryData(['anything', 'personal'], { phone: '0812' });
    useSavedForLaterStore.setState({ items: [{ productId: 'p1' } as never] });
    localStorage.setItem('toko:addresses:guest', '[{}]');
    localStorage.setItem('theme', 'dark');
    sessionStorage.setItem('checkout:step:c1', '{}');

    await act(() => result.current.logout());

    expect(queryClient.getQueryCache().getAll()).toEqual([]);
    expect(useSavedForLaterStore.getState().items).toEqual([]);
    expect(sessionStorage).toHaveLength(0);
    expect(localStorage.getItem('toko:addresses:guest')).toBeNull();
    expect(JSON.stringify({ ...localStorage })).not.toContain('jane');
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it("clears an expired session's data when somebody else signs in", async () => {
    localStorage.setItem('toko:last-user', 'somebody-else');
    useSavedForLaterStore.setState({ items: [{ productId: 'theirs' } as never] });
    vi.mocked(authApi.getCurrentUser).mockResolvedValue(loginUser);

    await signedIn();

    expect(release).toHaveBeenCalledExactlyOnceWith({ localOnly: true });
    expect(useSavedForLaterStore.getState().items).toEqual([]);
    expect(getAccessToken()).toBe('fresh-token');
    expect(localStorage.getItem('toko:last-user')).toBe('u1');
  });
});

describe('expired session', () => {
  const user = { id: 'u1', name: 'Jane', email: 'jane@shop.id', createdAt: '2026-01-01' };

  function NoteForm() {
    const { user: current, isLoading } = useAuth();
    const [note, setNote] = useState('');
    if (isLoading) return null;
    if (!current) return <p>guest</p>;
    return <input aria-label="note" value={note} onChange={(e) => setNote(e.target.value)} />;
  }

  beforeEach(async () => {
    localStorage.clear();
    setAccessToken('persisted-token');
    vi.mocked(cartApi.getActiveCart).mockResolvedValue(null as never);
    vi.mocked(authApi.getCurrentUser).mockResolvedValue(user);
    renderProvider(<NoteForm />);
    await userEvent.type(await screen.findByLabelText('note'), 'typed text');
    act(() => endSession('expired'));
  });

  afterEach(() => {
    setAccessToken(null);
    vi.clearAllMocks();
  });

  it('asks for the password on the same page and keeps what was typed', async () => {
    expect(await screen.findByRole('dialog', { name: 'Sesi Anda telah berakhir' })).toBeVisible();
    expect(screen.getByLabelText('Email')).toHaveValue('jane@shop.id');

    vi.mocked(authApi.login).mockRejectedValueOnce(
      new AuthError('invalid email or password', 'INVALID_CREDENTIALS', 401),
    );
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Masuk kembali' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email atau password salah.');

    vi.mocked(authApi.login).mockResolvedValueOnce({ user, accessToken: 'fresh' });
    await userEvent.click(screen.getByRole('button', { name: 'Masuk kembali' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByLabelText('note')).toHaveValue('typed text');
  });

  it('can be left by signing out', async () => {
    await userEvent.click(await screen.findByRole('button', { name: 'Keluar' }));
    expect(await screen.findByText('guest')).toBeVisible();
    expect(release).toHaveBeenCalledExactlyOnceWith({ localOnly: true });
  });
});
