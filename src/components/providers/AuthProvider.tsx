/**
 * Authentication Context Provider
 * Manages authentication state and provides auth methods
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { getAdminAccess } from '../../entities/admin/access';
import { AuthError, getAccessToken, setAccessToken } from '../../lib/api/apiClient';
import { queryKeys } from '../../lib/api/queryKeys';
import { authApi, cartApi } from '../../lib/api/services';
import { endSession, onSessionEvent } from '../../lib/api/session';
import type { User, LoginRequest, RegisterRequest } from '../../lib/api/types';
import { clearPersonalStorage, pendingLogout, rememberUser } from '../../shared/lib/personal-data';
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
  return true;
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  const mergeGuestCart = useCartStore((state) => state.mergeGuestCart);
  const queryClient = useQueryClient();
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const loadSession = useCallback(async () => {
    if (!getAccessToken()) return;
    try {
      // Parallel fetch: Get User & Get Active Cart
      const [currentUser, activeCart] = await Promise.all([
        authApi.getCurrentUser(),
        cartApi.getActiveCart().catch(() => null), // Gracefully handle if no active cart
      ]);

      if (claimBrowserFor(currentUser.id)) queryClient.clear();
      setUser(currentUser);

      // If server returns an active cart, force-update our store
      if (activeCart?.id) {
        useCartStore.getState().setCartId(activeCart.id);
      }

      // Ensure cart is synced after initialization
      await queryClient.invalidateQueries({ queryKey: queryKeys.cart() });
    } catch (error) {
      // Only clear token if it is explicitly an unauthorized API error (401 or 403)
      if (shouldEvictAccessToken(error)) {
        setAccessToken(null);
      } else {
        console.error('[AuthProvider] Auth initialization error (non-auth related):', error);
      }
    }
  }, [queryClient]);

  // Check for existing session on mount
  useEffect(() => {
    void loadSession().finally(() => setIsLoading(false));
    void flushPendingLogout();
    window.addEventListener('online', flushPendingLogout);
    return () => window.removeEventListener('online', flushPendingLogout);
  }, [loadSession]);

  // The session can also end or change outside this component: a refused refresh, or another tab.
  useEffect(
    () =>
      onSessionEvent((event) => {
        switch (event) {
          case 'expired':
            // Keep the page (and what was typed) and ask for the password on top of it.
            if (userRef.current) setIsSessionExpired(true);
            break;
          case 'signed-out':
            setUser(null);
            setIsSessionExpired(false);
            // Everything goes, not only the known personal keys: a query added later must not
            // survive into the next user's session. Public data is simply fetched again.
            queryClient.clear();
            clearLocalPersonalData();
            break;
          case 'switched':
            // Everything on screen belongs to the other account.
            window.location.reload();
            break;
          case 'renewed':
            setIsSessionExpired(false);
            if (userRef.current) void queryClient.invalidateQueries();
            else void loadSession();
            break;
        }
      }),
    [loadSession, queryClient],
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
  const beginSession = (signedIn: User) => {
    pendingLogout.clear();
    if (claimBrowserFor(signedIn.id)) queryClient.clear();
  };

  const login = async (data: LoginRequest) => {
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
  };

  const register = async (data: RegisterRequest) => {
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
  };

  /** Signs in again after the session expired, without touching the page underneath. */
  const resumeSession = async (password: string) => {
    if (!user) return;
    await authApi.login({ email: user.email, password });
    setIsSessionExpired(false);
    await queryClient.invalidateQueries();
  };

  /** Always signs out locally; a sign-out the API did not confirm is repeated once online. */
  const logout = async () => {
    setIsLoading(true);
    try {
      const { releasePushSubscription } = await import('../../entities/web-push/release');
      await releasePushSubscription();
      await authApi.logout();
    } catch {
      pendingLogout.set();
    } finally {
      endSession('signed-out');
      setIsLoading(false);
    }
  };

  const logoutAll = async () => {
    // The backend revokes this device's refresh session too and clears the
    // refresh cookie; the access token would otherwise stay usable until it
    // expires, so drop it and the local session right away.
    await authApi.logoutAllSessions();
    endSession('signed-out');
  };

  const refreshUser = async () => {
    try {
      const currentUser = await authApi.getCurrentUser();
      setUser(currentUser);
    } catch (error) {
      // A refused refresh has already ended the session; anything else 401/403 ends it here.
      if (shouldEvictAccessToken(error) && getAccessToken()) endSession('expired');
    }
  };

  const updateProfile = async (data: { name: string; phone?: string }) => {
    const updatedUser = await authApi.updateProfile(data);
    // PATCH /users/me returns the user without the tenant `role`/`permissions`
    // (only GET /auth/me sets them); keep the ones already known so admin
    // access does not fall back to the legacy global-role rule.
    const merged = withKnownTenantRole(updatedUser, user);
    setUser((prev) => withKnownTenantRole(updatedUser, prev));
    return merged;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        isAdmin: getAdminAccess(user).canEnter,
        login,
        register,
        logout,
        logoutAll,
        refreshUser,
        updateProfile,
      }}
    >
      {children}
      {isSessionExpired && user ? (
        <SessionExpiredDialog
          email={user.email}
          onSignIn={resumeSession}
          onSignOut={() => endSession('signed-out')}
        />
      ) : null}
    </AuthContext.Provider>
  );
}

/**
 * Case-insensitive role check. The backend sends lowercase role slugs, but the
 * comparison is normalised so a differently cased payload still matches.
 */
export function hasRole(user: User | null, role: string): boolean {
  if (!user?.roles) return false;
  const target = role.toLowerCase();
  return user.roles.some((entry) => entry.toLowerCase() === target);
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
