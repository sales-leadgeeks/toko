import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import { AdminGuard } from '@/components/admin/admin-guard';
import { CustomerGuard } from '@/components/customer-guard';
import { SignInRequired } from '@/components/sign-in-required';
import { ApiClientError } from '@/lib/api/errors';

const nav = vi.hoisted(() => ({ pathname: '/checkout', replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ replace: nav.replace }),
}));

const auth = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => auth.current,
  useOptionalAuth: () => auth.current,
}));

const guest = { isLoading: false, isAuthenticated: false, user: null };
const retrySession = vi.fn();

const PAGES = [
  ['a customer page', <CustomerGuard key="c">secret</CustomerGuard>],
  ['the admin area', <AdminGuard key="a">secret</AdminGuard>],
  ['an account page', <SignInRequired key="s" title="Profil" description="Masuk dulu" />],
] as const;

describe('a stored session whose user could not be loaded', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.current = {
      ...guest,
      isSessionUnknown: true,
      sessionError: new ApiClientError('down', 'INTERNAL', 503),
      retrySession,
    };
  });

  it.each(PAGES)('offers a retry on %s, not the login page', async (_name, page) => {
    renderWithIntl(page);
    expect(screen.getByRole('alert')).toHaveTextContent('Akun Anda belum bisa dimuat');
    expect(screen.queryByText('secret')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Masuk' })).not.toBeInTheDocument();
    expect(nav.replace).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(retrySession).toHaveBeenCalledOnce();
  });
});

describe('a signed-out visitor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.current = guest;
  });

  it('comes back to the admin page they asked for', () => {
    nav.pathname = '/admin/orders';
    window.history.replaceState(null, '', '/admin/orders?order=o1&page=2');
    renderWithIntl(<AdminGuard>secret</AdminGuard>);
    expect(nav.replace).toHaveBeenCalledWith(
      `/login?redirect=${encodeURIComponent('/admin/orders?order=o1&page=2')}`,
    );
    window.history.replaceState(null, '', '/');
  });
});
