/**
 * Authentication Context Provider
 * Manages authentication state and provides auth methods
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { getAdminAccess } from '../../entities/admin/access';
import {
  AbortError,
  ApiClientError,
  AuthError,
  getAccessToken,
  NetworkError,
  setAccessToken,
} from '../../lib/api/apiClient';
import { queryKeys } from '../../lib/api/queryKeys';
import { authApi, cartApi } from '../../lib/api/services';
import { endSession, onSessionEvent } from '../../lib/api/session';
import type { User, LoginRequest, RegisterRequest } from '../../lib/api/types';
import { queryRetryDelay } from '../../lib/query/default-options';
import {
  clearPersonalStorage,
  clearTabStorage,
  pendingLogout,
  rememberUser,
} from '../../shared/lib/personal-data';
import { useCartStore } from '../../stores/cart-store';
import { useCompareStore } from '../../stores/compare-store';
import { useSavedForLaterStore } from '../../stores/saved-for-later-store';
import { useSearchStore } from '../../stores/search-store';
import { SessionExpiredDialog } from '../session-expired-dialog';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  /**
   * This browser holds a session, but its user could not be loaded (offline, a failing API). The
   * visitor is neither signed in nor a guest: ask to retry instead of sending them to the login page.
   */
  isSessionUnknown: boolean;
  /** Why the user could not be loaded, while `isSessionUnknown`. */
  sessionError: unknown;
  /** Loads the user again; it is also tried automatically. */
  retrySession: () => void;
  /**
   * True when the signed-in user may enter the admin area: any staff role in the
   * current tenant (`permissions` from `/auth/me`) or the global `admin` role.
   * Per-section access comes from `useAdminAccess()`.
   */
  isAdmin: boolean;
  login: (data: LoginRequest) => Promise<void>;
  register: (data: RegisterRequest) => Promise<void>;
  logout: () => Promise<void>;
  /**
   * Revokes every session of the user (`POST /auth/logout/all`), including this
   * one, then clears the local session like `logout`.
   */
  logoutAll: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateProfile: (data: { name: string; phone?: string }) => Promise<User>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** Empties every personal store and storage key, so the next person using this browser starts clean. */
function clearLocalPersonalData() {
  useCartStore.getState().clearCart();
  useCompareStore.getState().clear();
  useSavedForLaterStore.getState().clear();
  const search = useSearchStore.getState();
  search.setTerm('');
  search.clearRecentSearches();
  // Last: the stores above persist their empty state.
  clearPersonalStorage();
}

/** Clears what a previous account left behind (its session expired without a sign-out). */
function claimBrowserFor(userId: string): boolean {
  if (!rememberUser(userId)) return false;
  clearLocalPersonalData();
  rememberUser(userId);
  // The token belongs to the new user by now, so only the browser can end the old subscription.
  void releasePush({ localOnly: true });
  return true;
}

async function releasePush(options?: { localOnly?: boolean; everyDevice?: boolean }) {
  try {
    const { releasePushSubscription } = await import('../../entities/web-push/release');
    await releasePushSubscription(options);
  } catch {
    // The module could not be downloaded; a sign-out must not depend on it.
  }
}

/** Revokes a session whose sign-out the API never confirmed (the browser was offline). */
async function flushPendingLogout() {
  if (!pendingLogout.isSet() || getAccessToken()) return;
  try {
    await authApi.logout();
    pendingLogout.clear();
  } catch {
    // Still offline; tried again on the next `online` event or page load.
  }
}

/** Automatic attempts after the first one failed; later ones follow `online` or the user. */
const MAX_SESSION_RETRIES = 5;

/** Whether loading the user may succeed unchanged a moment later. */
function isTransient(error: unknown): boolean {
  if (error instanceof ApiClientError) return error.status >= 500 || error.status === 429;
  return error instanceof NetworkError || error instanceof AbortError;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  /** Set while a stored session has no loaded user because loading it failed. */
  const [sessionFailure, setSessionFailure] = useState<{ error: unknown } | null>(null);
  const mergeGuestCart = useCartStore((state) => state.mergeGuestCart);
  const queryClient = useQueryClient();
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  /**
   * Numbers the loads of the user. Only the latest may change anything, and not once the session was
   * settled another way.
   */
  const loadsRef = useRef({ latest: 0, settled: 0 });
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** Drops running and scheduled attempts, because the session was settled another way. */
  const settleSession = useCallback(() => {
    loadsRef.current.settled = loadsRef.current.latest;
    clearTimeout(retryTimerRef.current);
    setSessionFailure(null);
  }, []);

  const loadSession = useCallback(async () => {
    clearTimeout(retryTimerRef.current);
    const loads = loadsRef.current;
    const load = ++loads.latest;
    const isCurrent = () => load === loads.latest && load > loads.settled;

    const attempt = async (failures: number): Promise<void> => {
      if (!getAccessToken()) {
        setSessionFailure(null);
        return;
      }
      try {
        // Parallel fetch: Get User & Get Active Cart
        const [currentUser, activeCart] = await Promise.all([
          authApi.getCurrentUser(),
          cartApi.getActiveCart().catch(() => null), // Gracefully handle if no active cart
        ]);
        if (!isCurrent()) return;

        if (claimBrowserFor(currentUser.id)) queryClient.clear();
        setSessionFailure(null);
        setUser(currentUser);

        // If server returns an active cart, force-update our store
        if (activeCart?.id) {
          useCartStore.getState().setCartId(activeCart.id);
        }
        // The sign-in can have happened in another tab, with a guest's cart still open here. Not
        // awaited: a slow cart must not keep the page waiting.
        void mergeGuestCart();

        // Ensure cart is synced after initialization
        await queryClient.invalidateQueries({ queryKey: queryKeys.cart() });
      } catch (error) {
        if (!isCurrent()) return;
        // Only clear token if it is explicitly an unauthorized API error (401 or 403)
        if (shouldEvictAccessToken(error)) {
          setAccessToken(null);
          setSessionFailure(null);
          return;
        }
        console.error('[AuthProvider] Auth initialization error (non-auth related):', error);
        setSessionFailure({ error });
        if (failures < MAX_SESSION_RETRIES && isTransient(error)) {
          retryTimerRef.current = setTimeout(
            () => void attempt(failures + 1),
            queryRetryDelay(failures, error),
          );
        }
      }
    };
    await attempt(0);
    if (load === loads.latest) setIsLoading(false);
  }, [mergeGuestCart, queryClient]);

  /** `loadSession` with the loading state, for a moment in which nothing else is shown. */
  const loadSessionVisibly = useCallback(() => {
    setIsLoading(true);
    void loadSession();
  }, [loadSession]);

  // Check for existing session on mount
  useEffect(() => {
    void loadSession();
    void flushPendingLogout();
    window.addEventListener('online', flushPendingLogout);
    return () => {
      window.removeEventListener('online', flushPendingLogout);
      clearTimeout(retryTimerRef.current);
    };
  }, [loadSession]);

  const isSessionUnknown = user === null && sessionFailure !== null;
  useEffect(() => {
    if (!isSessionUnknown) return;
    const onOnline = () => void loadSession();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [isSessionUnknown, loadSession]);

  // The session can also end or change outside this component: a refused refresh, or another tab.
  useEffect(
    () =>
      onSessionEvent((event) => {
        switch (event) {
          case 'expired':
            // Keep the page (and what was typed) and ask for the password on top of it.
            if (userRef.current) setIsSessionExpired(true);
            else settleSession();
            break;
          case 'signed-out':
            settleSession();
            setUser(null);
            setIsSessionExpired(false);
            // Everything goes, not only the known personal keys: a query added later must not
            // survive into the next user's session. Public data is simply fetched again.
            queryClient.clear();
            clearLocalPersonalData();
            break;
          case 'switched':
            // Everything on screen and in this tab's storage belongs to the other account.
            clearTabStorage();
            window.location.reload();
            break;
          case 'renewed':
            setIsSessionExpired(false);
            if (userRef.current) void queryClient.invalidateQueries();
            else loadSessionVisibly();
            break;
        }
      }),
    [loadSessionVisibly, queryClient, settleSession],
  );

  // Renew the token shortly before its 15 minutes are over. Hidden tabs renew on their next request.
  useEffect(() => {
    if (!user) return;

    const interval = setInterval(
      async () => {
        if (document.visibilityState === 'hidden' || !getAccessToken()) return;
        try {
          await authApi.refresh();
        } catch (error) {
          console.error('Failed to refresh token:', error);
        }
      },
      14 * 60 * 1000,
    ); // 14 minutes

    return () => clearInterval(interval);
  }, [user]);

  /** Runs right after a successful sign-in, before anything of this user is stored. */
  const beginSession = useCallback(
    (signedIn: User) => {
      settleSession();
      pendingLogout.clear();
      if (claimBrowserFor(signedIn.id)) queryClient.clear();
    },
    [queryClient, settleSession],
  );

  const login = useCallback(
    async (data: LoginRequest) => {
      setIsLoading(true);
      try {
        const response = await authApi.login(data);
        beginSession(response.user);
        setUser(await withTenantRole(response.user));

        // Merge guest cart after login
        await mergeGuestCart();

        // Invalidate cart queries to ensure UI syncs with new user's cart
        await queryClient.invalidateQueries({ queryKey: queryKeys.cart() });
      } finally {
        setIsLoading(false);
      }
    },
    [beginSession, mergeGuestCart, queryClient],
  );

  const register = useCallback(
    async (data: RegisterRequest) => {
      setIsLoading(true);
      try {
        const response = await authApi.register(data);
        beginSession(response.user);
        setUser(await withTenantRole(response.user));

        // Merge guest cart after registration
        await mergeGuestCart();

        // Invalidate cart queries
        await queryClient.invalidateQueries({ queryKey: queryKeys.cart() });
      } finally {
        setIsLoading(false);
      }
    },
    [beginSession, mergeGuestCart, queryClient],
  );

  /** Signs in again after the session expired, without touching the page underneath. */
  const resumeSession = async (password: string) => {
    if (!user) return;
    await authApi.login({ email: user.email, password });
    setIsSessionExpired(false);
    await queryClient.invalidateQueries();
  };

  /** Always signs out locally; a sign-out the API did not confirm is repeated once online. */
  const logout = useCallback(async () => {
    setIsLoading(true);
    try {
      await releasePush();
      await authApi.logout();
    } catch {
      pendingLogout.set();
    } finally {
      endSession('signed-out');
      setIsLoading(false);
    }
  }, []);

  const logoutAll = useCallback(async () => {
    // The backend revokes this device's refresh session too and clears the
    // refresh cookie; the access token would otherwise stay usable until it
    // expires, so drop it and the local session right away.
    await authApi.logoutAllSessions();
    await releasePush({ everyDevice: true });
    endSession('signed-out');
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const currentUser = await authApi.getCurrentUser();
      setUser(currentUser);
    } catch (error) {
      // A refused refresh has already ended the session; anything else 401/403 ends it here.
      if (shouldEvictAccessToken(error) && getAccessToken()) endSession('expired');
    }
  }, []);

  const updateProfile = useCallback(async (data: { name: string; phone?: string }) => {
    const updatedUser = await authApi.updateProfile(data);
    // PATCH /users/me returns the user without the tenant `role`/`permissions`
    // (only GET /auth/me sets them); keep the ones already known so admin
    // access does not fall back to the legacy global-role rule.
    const merged = withKnownTenantRole(updatedUser, userRef.current);
    setUser((prev) => withKnownTenantRole(updatedUser, prev));
    return merged;
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      isAuthenticated: !!user,
      isSessionUnknown,
      sessionError: isSessionUnknown ? sessionFailure?.error : null,
      retrySession: loadSessionVisibly,
      isAdmin: getAdminAccess(user).canEnter,
      login,
      register,
      logout,
      logoutAll,
      refreshUser,
      updateProfile,
    }),
    [
      user,
      isLoading,
      isSessionUnknown,
      sessionFailure,
      loadSessionVisibly,
      login,
      register,
      logout,
      logoutAll,
      refreshUser,
      updateProfile,
    ],
  );

  /** The session of the subscribed user is gone, so only the browser can stop its notifications. */
  const leaveExpiredSession = () => {
    void releasePush({ localOnly: true });
    endSession('signed-out');
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
      {isSessionExpired && user ? (
        <SessionExpiredDialog
          email={user.email}
          onSignIn={resumeSession}
          onSignOut={leaveExpiredSession}
        />
      ) : null}
    </AuthContext.Provider>
  );
}

/**
 * Login and register responses omit the tenant `role`/`permissions`, which only
 * `GET /auth/me` returns; read them so admin access is known right after sign-in.
 * Falls back to the auth response user when `/auth/me` fails.
 */
async function withTenantRole(user: User): Promise<User> {
  try {
    return await authApi.getCurrentUser();
  } catch {
    return user;
  }
}

/**
 * `updated` (the signed-in user's own profile) with the tenant
 * `role`/`permissions` of `previous` when `updated` lacks them.
 */
function withKnownTenantRole(updated: User, previous: User | null): User {
  if (!previous) return updated;
  return {
    ...updated,
    role: updated.role ?? previous.role,
    permissions: updated.permissions ?? previous.permissions,
  };
}

function shouldEvictAccessToken(error: unknown): boolean {
  if (error instanceof AuthError) {
    return true;
  }

  if (typeof error !== 'object' || error === null || !('status' in error)) {
    return false;
  }

  return error.status === 401 || error.status === 403;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
}

/**
 * Used by route guards that may be rendered independently in component tests.
 * The app shell always supplies AuthProvider; an absent provider only occurs in
 * isolated rendering where the guarded content should stay inspectable.
 */
export function useOptionalAuth() {
  return useContext(AuthContext);
}
